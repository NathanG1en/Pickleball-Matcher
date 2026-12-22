import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createHash } from "crypto";

import { updateGroupOrganizersAction } from "@/app/actions/group-organizers";
import {
  playerSignupAction,
  resetPasswordAction,
  updatePlayerEmailAction,
} from "@/app/actions/player-account";
import { importPlayersAction } from "@/app/actions/players";
import { duplicateSessionAction } from "@/app/actions/sessions";
import { createTournamentAction } from "@/app/actions/tournaments";
import { recordTrainingResultAction } from "@/app/actions/training";
import { InMemoryRepositories } from "@/test-support/in-memory-repositories";
import type { PlayerRecord } from "@/lib/domain/types";
import { setTestDependencies } from "@/lib/server/dependencies";

/**
 * #225: each of these actions makes several writes that must land together. Every test
 * here fails on the code before #225, where a failure part-way left the earlier writes.
 */

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/headers", () => ({
  cookies: vi.fn(async () => ({ get: () => undefined, set: () => undefined, delete: () => undefined })),
}));

vi.mock("@/app/actions/action-context", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/app/actions/action-context")>();
  return {
    ...actual,
    getActivePlayerAccountId: vi.fn(async () => "acc-host"),
    requirePlayer: vi.fn(async () => "acc-host"),
    requireOrganizer: vi.fn(async () => null),
    requireGroupPermission: vi.fn(async (groupId: string) => ({
      group: { id: groupId, name: "Home Club", createdAt: new Date(), ownerAccountId: "acc-host" },
      accountId: "acc-host",
      isHost: true,
    })),
  };
});

const fail = () => { throw new Error("Simulated database failure."); };

const player = (id: string, gender: PlayerRecord["gender"] = null): PlayerRecord => ({
  id, groupId: "g1", name: id, gender, initialRating: 1000, rating: 1000, ratedGamesPlayed: 0, active: true,
});

describe("multi-write actions are single transactions (#225)", () => {
  let repository: InMemoryRepositories;

  beforeEach(() => {
    vi.stubEnv("PLAYER_SESSION_SECRET", "player-session-secret-for-transaction-tests-32b");
    repository = new InMemoryRepositories({
      groups: [{ id: "g1", name: "Home Club", createdAt: new Date(), ownerAccountId: "acc-host" }],
      playerAccounts: [
        { id: "acc-host", username: "host_player", name: "Host Player", skillLevel: "intermediate",
          initialRating: 1000, createdAt: new Date(), email: "host@example.test", emailVerified: true },
        { id: "acc-a", username: "organizer_a", name: "Organizer A", skillLevel: "intermediate",
          initialRating: 1000, createdAt: new Date() },
        { id: "acc-b", username: "organizer_b", name: "Organizer B", skillLevel: "intermediate",
          initialRating: 1000, createdAt: new Date() },
      ],
      players: [player("p-man", "male"), player("p-other")],
      challengeTemplates: [{
        id: "ch_wall", scope: "system", title: "Wall Dink Streak", slug: "wall-dink-streak",
        description: "Wall practice", instructions: "Hit against a wall", skillCategory: "dinking",
        participantFormat: "individual", trackingFormat: "highest_score", scoreUnit: "dinks",
        higherIsBetter: true, isActive: true, createdAt: new Date(), updatedAt: new Date(),
      }],
    });
    setTestDependencies({ repository });
  });

  afterEach(() => {
    setTestDependencies(null);
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("a password reset link works once, even when submitted twice at the same time", async () => {
    const rawToken = "made-up-reset-token-for-tests";
    await repository.createPasswordResetToken({
      id: "rst_test", accountId: "acc-host",
      tokenHash: createHash("sha256").update(rawToken).digest("hex"),
      expiresAt: new Date(Date.now() + 60 * 60 * 1000), createdAt: new Date(),
    });
    const updates = vi.spyOn(repository, "updatePlayerAccountPassword");

    const results = await Promise.all([
      resetPasswordAction({ token: rawToken, password: "first-new-password" }),
      resetPasswordAction({ token: rawToken, password: "second-new-password" }),
    ]);

    expect(results.filter((result) => result.ok)).toHaveLength(1);
    expect(updates).toHaveBeenCalledTimes(1);
    expect(repository.state.passwordResetTokens).toHaveLength(0);
  });

  it("a failed email change leaves the old verification links and sends nothing new", async () => {
    await repository.createEmailVerificationToken({
      id: "evt_existing", accountId: "acc-host", email: "host@example.test", tokenHash: "existing-hash",
      expiresAt: new Date(Date.now() + 60 * 60 * 1000), createdAt: new Date(),
    });
    vi.spyOn(repository, "updatePlayerAccountEmail").mockImplementation(fail);

    const result = await updatePlayerEmailAction({ email: "new-address@example.test" });

    expect(result.ok).toBe(false);
    expect(repository.state.emailVerificationTokens.map((token) => token.id)).toEqual(["evt_existing"]);
    expect((await repository.getPlayerAccount("acc-host"))?.email).toBe("host@example.test");
  });

  it("a failed signup leaves no account behind", async () => {
    vi.spyOn(repository, "createEmailVerificationToken").mockImplementation(fail);

    const result = await playerSignupAction({
      username: "new_player", name: "New Player", email: "new-player@example.test", gender: "male",
      password: "secure-password-123", skillLevel: "intermediate", customRating: false, initialRating: 1_000,
    });

    expect(result.ok).toBe(false);
    expect(await repository.getPlayerAccountByUsername("new_player")).toBeNull();
  });

  it("a refused tournament does not save the genders set in its form", async () => {
    const result = await createTournamentAction({
      groupId: "g1", name: "Singles night", divisions: ["womens_singles"],
      playerIds: ["p-man", "p-other"], playerGenders: { "p-other": "male" },
    });

    expect(result.ok).toBe(false);
    const roster = await repository.listPlayers("g1");
    expect(roster.find((p) => p.id === "p-other")?.gender ?? null).toBeNull();
  });

  it("an organizer change that fails part-way changes nothing", async () => {
    await repository.addGroupOrganizer("g1", "acc-a");
    vi.spyOn(repository, "addGroupOrganizer").mockImplementation(fail);

    const result = await updateGroupOrganizersAction({ groupId: "g1", addAccountIds: ["acc-b"], removeAccountIds: ["acc-a"] });

    expect(result.ok).toBe(false);
    const organizers = (await repository.listGroupOrganizers("g1")).map((o) => o.accountId);
    expect(organizers).toContain("acc-a");
    expect(organizers).not.toContain("acc-b");
  });

  it("a training result is not kept when adding its drill to the week fails", async () => {
    vi.spyOn(repository, "savePersonalWeeklyTrainingPlan").mockImplementation(fail);

    const result = await recordTrainingResultAction({ challengeId: "ch_wall", scorePrimary: 30 });

    expect(result.ok).toBe(false);
    expect(repository.state.trainingResults).toHaveLength(0);
  });

  it("an imported guest whose check-in fails is not left on the roster", async () => {
    await repository.insertSession(
      { id: "s1", groupId: "g1", courtCount: 1, courtPlayerCounts: [4], status: "active", currentRoundNumber: 0,
        startedAt: new Date(), endedAt: null, version: 1, type: "regular" },
      [],
    );
    vi.spyOn(repository, "saveAttendance").mockImplementation(fail);

    const result = await importPlayersAction({
      groupId: "g1", sessionId: "s1", entries: [{ kind: "guest", name: "Walk In", initialRating: 3.5 }],
    });

    expect(result.ok && result.data.errors).toHaveLength(1);
    expect((await repository.listPlayers("g1")).some((p) => p.name === "Walk In")).toBe(false);
  });

  it("a duplicated open play session is not left without its round", async () => {
    await repository.insertSession(
      { id: "s-old", groupId: "g1", courtCount: 1, courtPlayerCounts: [4], status: "completed", currentRoundNumber: 1,
        startedAt: new Date(Date.now() - 3_600_000), endedAt: new Date(Date.now() - 1_800_000), version: 2, type: "open_play" },
      [{ sessionId: "s-old", playerId: "p-man", joinedRound: 1, leftRound: null }],
    );
    vi.spyOn(repository, "insertStartedRound").mockImplementation(fail);

    const result = await duplicateSessionAction({ groupId: "g1", sessionId: "s-old" });

    expect(result.ok).toBe(false);
    expect((await repository.listSessions("g1")).map((s) => s.id)).toEqual(["s-old"]);
  });
});
