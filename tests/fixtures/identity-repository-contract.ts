import { expect, it } from "vitest";

import type { IdentityRepository } from "@/lib/domain/repositories";
import type { PlayerAccountRecord } from "@/lib/domain/types";

/**
 * What every IdentityRepository must do (#224): accounts, sign-in tokens and OAuth links
 * behave the same in Postgres and in the in-memory fake, so the identity area can move
 * behind its own implementation and be proved unchanged.
 *
 * `repository()` must return a repository with no player accounts in it.
 */
export function identityRepositoryContract(repository: () => IdentityRepository) {
  const at = new Date("2026-10-06T12:00:00.000Z");
  const later = new Date("2026-10-07T12:00:00.000Z");
  const account = (id: string, username: string, email: string | null = null): PlayerAccountRecord => ({
    id, username, name: username.toUpperCase(), skillLevel: "intermediate", initialRating: 1000,
    passwordHash: "hash-1", email, emailVerified: false, createdAt: at,
  });

  it("finds an account by id, username and email", async () => {
    const repo = repository();
    await repo.createPlayerAccount(account("acct-1", "riley", "riley@example.test"));

    expect((await repo.getPlayerAccount("acct-1"))?.username).toBe("riley");
    expect((await repo.getPlayerAccountByUsername("riley"))?.id).toBe("acct-1");
    expect((await repo.getPlayerAccountByEmail("riley@example.test"))?.id).toBe("acct-1");
    expect(await repo.getPlayerAccount("missing")).toBeNull();
    expect(await repo.getPlayerAccountByUsername("missing")).toBeNull();
    expect(await repo.getPlayerAccountByEmail("missing@example.test")).toBeNull();
  });

  it("saves profile changes", async () => {
    const repo = repository();
    await repo.createPlayerAccount(account("acct-1", "riley"));

    await repo.updatePlayerAccountName("acct-1", "Riley Q");
    await repo.updatePlayerAccountUsername("acct-1", "rileyq");
    await repo.updatePlayerAccountGender("acct-1", "female");
    await repo.updatePlayerAccountAvatar("acct-1", "#123456", "paddle");
    await repo.updatePlayerAccountEmail("acct-1", "rq@example.test", true);

    expect(await repo.getPlayerAccount("acct-1")).toMatchObject({
      name: "Riley Q", username: "rileyq", gender: "female", avatarColor: "#123456", avatarIcon: "paddle",
      email: "rq@example.test", emailVerified: true,
    });
    expect(await repo.getPlayerAccountByUsername("riley")).toBeNull();
  });

  it("moves the session version on when the password changes", async () => {
    const repo = repository();
    await repo.createPlayerAccount(account("acct-1", "riley"));
    const before = await repo.getPlayerSessionVersion("acct-1");

    await repo.updatePlayerAccountPassword("acct-1", "hash-2");

    expect(before).not.toBeNull();
    expect(await repo.getPlayerSessionVersion("acct-1")).toBe(before! + 1);
    expect((await repo.getPlayerAccount("acct-1"))?.passwordHash).toBe("hash-2");
    expect(await repo.getPlayerSessionVersion("missing")).toBeNull();
  });

  it("uses each password reset token once", async () => {
    const repo = repository();
    await repo.createPlayerAccount(account("acct-1", "riley"));
    await repo.createPasswordResetToken({ id: "reset-1", accountId: "acct-1", tokenHash: "th-1", expiresAt: later, createdAt: at });

    expect(await repo.getPasswordResetToken("th-1")).toMatchObject({ id: "reset-1", accountId: "acct-1" });
    expect(await repo.deletePasswordResetToken("reset-1")).toBe(true);
    expect(await repo.deletePasswordResetToken("reset-1")).toBe(false);
    expect(await repo.getPasswordResetToken("th-1")).toBeNull();
  });

  it("clears only one account's password reset tokens", async () => {
    const repo = repository();
    await repo.createPlayerAccount(account("acct-1", "riley"));
    await repo.createPlayerAccount(account("acct-2", "sam"));
    await repo.createPasswordResetToken({ id: "reset-1", accountId: "acct-1", tokenHash: "th-1", expiresAt: later, createdAt: at });
    await repo.createPasswordResetToken({ id: "reset-2", accountId: "acct-2", tokenHash: "th-2", expiresAt: later, createdAt: at });

    await repo.deletePasswordResetTokensForAccount("acct-1");

    expect(await repo.getPasswordResetToken("th-1")).toBeNull();
    expect(await repo.getPasswordResetToken("th-2")).not.toBeNull();
  });

  it("uses each email verification token once and clears them per account", async () => {
    const repo = repository();
    await repo.createPlayerAccount(account("acct-1", "riley"));
    await repo.createPlayerAccount(account("acct-2", "sam"));
    const token = (id: string, accountId: string, tokenHash: string) =>
      ({ id, accountId, email: `${accountId}@example.test`, tokenHash, expiresAt: later, createdAt: at });
    await repo.createEmailVerificationToken(token("verify-1", "acct-1", "vh-1"));
    await repo.createEmailVerificationToken(token("verify-2", "acct-1", "vh-2"));
    await repo.createEmailVerificationToken(token("verify-3", "acct-2", "vh-3"));

    expect(await repo.getEmailVerificationToken("vh-1")).toMatchObject({ id: "verify-1", email: "acct-1@example.test" });
    expect(await repo.deleteEmailVerificationToken("verify-1")).toBe(true);
    expect(await repo.deleteEmailVerificationToken("verify-1")).toBe(false);

    await repo.deleteEmailVerificationTokensForAccount("acct-1");

    expect(await repo.getEmailVerificationToken("vh-2")).toBeNull();
    expect(await repo.getEmailVerificationToken("vh-3")).not.toBeNull();
  });

  it("links OAuth accounts to a player", async () => {
    const repo = repository();
    await repo.createPlayerAccount(account("acct-1", "riley"));
    await repo.createOAuthAccount({ id: "oauth-1", accountId: "acct-1", provider: "google", providerUserId: "g-1", email: "riley@example.test", createdAt: at });
    await repo.createOAuthAccount({ id: "oauth-2", accountId: "acct-1", provider: "apple", providerUserId: "a-1", email: null, createdAt: at });

    expect(await repo.getOAuthAccount("google", "g-1")).toMatchObject({ id: "oauth-1", accountId: "acct-1" });
    expect(await repo.getOAuthAccount("apple", "g-1")).toBeNull();
    expect((await repo.listOAuthAccountsForPlayer("acct-1")).map((link) => link.id).sort()).toEqual(["oauth-1", "oauth-2"]);
    expect(await repo.listOAuthAccountsForPlayer("acct-2")).toEqual([]);
  });

  it("saves profile privacy", async () => {
    const repo = repository();
    await repo.createPlayerAccount(account("acct-1", "riley"));
    const visibility = { profile: "everyone", activities: "group_members", ratingStats: "only_you", chemistry: "group_members", groups: "everyone" } as const;

    await repo.updatePlayerPrivacy("acct-1", false, visibility);

    expect(await repo.getPlayerAccount("acct-1")).toMatchObject({ isPublic: false, visibilitySettings: visibility });
  });

  it("finds accounts by search", async () => {
    const repo = repository();
    await repo.createPlayerAccount(account("acct-1", "riley"));
    await repo.createPlayerAccount(account("acct-2", "sam"));

    expect((await repo.searchPlayerAccounts("ril")).map((found) => found.id)).toEqual(["acct-1"]);
    expect((await repo.listPlayerAccounts("sam")).map((found) => found.id)).toEqual(["acct-2"]);
  });
}
