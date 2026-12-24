import { beforeEach, describe, expect, it } from "vitest";

import type { GroupAccess } from "@/lib/auth/group-access";
import type { PasswordHasher } from "@/lib/auth/passwords";
import { GOOGLE_EMAIL_UNVERIFIED, PlayerAccountService } from "@/lib/domain/player-account-service";
import { InMemoryRepositories } from "@/test-support/in-memory-repositories";

const NOW = new Date("2026-06-10T12:00:00Z");

/** A fast stand-in for bcrypt: the "hash" is the password with a prefix. */
const fakePasswords: PasswordHasher = {
  hash: async (password) => `hashed:${password}`,
  matches: async (password, passwordHash) => passwordHash === `hashed:${password}`,
};

const signUp = {
  username: "Dinker",
  name: "Dan Dinker",
  gender: "male" as const,
  password: "test-password-1",
  skillLevel: "advanced" as const,
  customRating: false,
  initialRating: 3.5,
  email: "dan@example.test",
};

describe("PlayerAccountService", () => {
  let repository: InMemoryRepositories;
  let service: PlayerAccountService;
  let now: Date;

  beforeEach(() => {
    now = NOW;
    repository = new InMemoryRepositories({
      groups: [{ id: "g1", name: "Group", createdAt: NOW }],
      playerAccounts: [
        { id: "acc-other", username: "taken", name: "Other", skillLevel: "beginner", initialRating: 900, email: "other@example.test", createdAt: NOW },
      ],
    });
    let id = 0;
    service = new PlayerAccountService(repository, { now: () => now, nextId: (prefix) => `${prefix}_${++id}`, passwords: fakePasswords });
  });

  it("signs up with a lower-cased username, the skill level's rating and a verification link", async () => {
    const { accountId, verification } = await service.signUp(signUp);

    const account = await repository.getPlayerAccount(accountId);
    expect(account).toMatchObject({ id: "usr_1", username: "dinker", initialRating: 1_100, passwordHash: "hashed:test-password-1", emailVerified: false });
    expect(verification).not.toBeNull();
    expect(await service.verifyEmailWithLink(verification!.rawToken)).toBe("dan@example.test");
    expect((await repository.getPlayerAccount(accountId))?.emailVerified).toBe(true);
    expect(await service.verifyEmailWithLink(verification!.rawToken)).toBeNull();
  });

  it("authenticates by username or email and refuses a wrong password", async () => {
    const { accountId } = await service.signUp(signUp);
    expect((await service.authenticate("dinker", "test-password-1"))?.id).toBe(accountId);
    expect((await service.authenticate("dan@example.test", "test-password-1"))?.id).toBe(accountId);
    expect(await service.authenticate("dinker", "wrong-password")).toBeNull();
    expect(await service.authenticate("nobody", "test-password-1")).toBeNull();
  });

  it("refuses a Google sign-up whose username is taken and answers an existing account for the email", async () => {
    await expect(
      service.completeGoogleSignup("new@example.test", { username: "TAKEN", name: "N", gender: "female", skillLevel: "beginner", initialRating: 900 }),
    ).rejects.toMatchObject({ code: "CONFLICT", field: "username", message: "That username is already taken." });
    const other = { username: "fresh", name: "N", gender: "female", skillLevel: "beginner", initialRating: 900 } as const;
    await expect(service.completeGoogleSignup("other@example.test", other)).rejects.toMatchObject({
      code: "CONFLICT", message: GOOGLE_EMAIL_UNVERIFIED,
    });
    await repository.updatePlayerAccountEmail("acc-other", "other@example.test", true);
    expect(
      await service.completeGoogleSignup("other@example.test", { username: "fresh", name: "N", gender: "female", skillLevel: "beginner", initialRating: 900 }),
    ).toEqual({ accountId: "acc-other", existing: true });
  });

  it("changes username and email only to values no other account has", async () => {
    const { accountId } = await service.signUp(signUp);
    await expect(service.changeUsername(accountId, "Taken")).rejects.toThrow("That username is already taken.");
    expect(await service.changeUsername(accountId, "NewName")).toBe("newname");
    await expect(service.changeEmail(accountId, "OTHER@example.test")).rejects.toMatchObject({ field: "email" });
    await expect(service.changeEmail(accountId, " dan@example.test ")).rejects.toThrow(
      "New email address must be different from current email address.",
    );
    const changed = await service.changeEmail(accountId, "Dan2@Example.test");
    expect(changed.email).toBe("dan2@example.test");
    expect(await repository.getPlayerAccount(accountId)).toMatchObject({ email: "dan2@example.test", emailVerified: false });
  });

  it("resets a password with a live link once, and refuses an expired one", async () => {
    const { accountId } = await service.signUp(signUp);
    const issued = await service.requestPasswordReset("dinker");
    expect(issued?.email).toBe("dan@example.test");

    expect(await service.resetPasswordWithLink(issued!.reset.rawToken, "new-password-1")).toBe(accountId);
    expect(await service.authenticate("dinker", "new-password-1")).not.toBeNull();
    expect(await service.resetPasswordWithLink(issued!.reset.rawToken, "another-password-1")).toBeNull();
    expect(await service.resetPasswordWithLink("not-a-link", "another-password-1")).toBeNull();

    const late = await service.requestPasswordReset("dan@example.test");
    now = new Date(NOW.getTime() + 2 * 60 * 60 * 1000);
    await expect(service.resetPasswordWithLink(late!.reset.rawToken, "another-password-1")).rejects.toThrow(
      "This reset code or link is invalid or has expired. Please request a new one.",
    );
    await expect(service.resetPasswordWithLink("x", "é".repeat(40))).rejects.toThrow("Password must be 72 bytes or fewer.");
  });

  it("checks the current password before changing it", async () => {
    const { accountId } = await service.signUp(signUp);
    await expect(service.changePassword(accountId, undefined, "new-password-1")).rejects.toMatchObject({ field: "currentPassword", message: "Current password is required." });
    await expect(service.changePassword(accountId, "wrong", "new-password-1")).rejects.toMatchObject({ field: "currentPassword", message: "Current password is incorrect." });
    await service.changePassword(accountId, "test-password-1", "new-password-1");
    expect(await service.authenticate("dinker", "new-password-1")).not.toBeNull();
  });

  it("joins groups by invite and refuses hosts who try to leave", async () => {
    const { accountId } = await service.signUp(signUp);
    await expect(service.joinGroupViaInvite(accountId, "missing")).rejects.toThrow("This group does not exist.");
    await service.joinGroupViaInvite(accountId, "g1");

    const host = { isHost: async () => true } as unknown as GroupAccess;
    await expect(service.leaveGroup(host, accountId, "g1")).rejects.toThrow("Hosts cannot leave their own group.");
  });

  it("refuses preference changes when signed out", async () => {
    await expect(service.updateUiPreferences(null, {})).rejects.toThrow("Not signed in.");
    await expect(service.updateUiPreferences("missing", {})).rejects.toThrow("Player account not found.");
  });
});
