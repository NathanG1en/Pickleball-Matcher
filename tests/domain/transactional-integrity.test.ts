import { describe, expect, it, vi } from "vitest";
import { InMemoryRepositories } from "@/test-support/in-memory-repositories";
import { SessionAdminService } from "@/lib/domain/session-admin-service";
import { RosterService } from "@/lib/domain/roster-service";
import { TrainingService } from "@/lib/domain/training-service";
import { PlayerAccountService } from "@/lib/domain/player-account-service";

const fixedNow = () => new Date("2026-12-25T15:00:00.000Z");

describe("Transactional integrity & training auth parity (#328)", () => {
  it("allows a group host (ownerAccountId) to update and delete group training results in-memory", async () => {
    const repo = new InMemoryRepositories({
      groups: [
        { id: "grp_1", name: "Club", createdAt: fixedNow(), isPublic: true, ownerAccountId: "acc_host" },
      ],
      playerAccounts: [
        { id: "acc_host", username: "host", name: "Host", isPublic: true, passwordHash: "h", skillLevel: "intermediate", initialRating: 1200, createdAt: fixedNow() },
        { id: "acc_member", username: "member", name: "Member", isPublic: true, passwordHash: "h", skillLevel: "intermediate", initialRating: 1200, createdAt: fixedNow() },
      ],
      players: [
        { id: "p_host", groupId: "grp_1", name: "Host", initialRating: 1200, rating: 1200, ratedGamesPlayed: 0, active: true, accountId: "acc_host" },
        { id: "p_member", groupId: "grp_1", name: "Member", initialRating: 1200, rating: 1200, ratedGamesPlayed: 0, active: true, accountId: "acc_member" },
      ],
    });

    await repo.recordTrainingResult({
      id: "tr_1",
      challengeId: "dink-rally",
      groupId: "grp_1",
      accountId: "acc_member",
      loggedByPlayerId: "p_member",
      scorePrimary: 20,
      scoreSecondary: null,
      metricValue: 20,
      completed: true,
      notes: null,
      recordedAt: fixedNow(),
      version: 1,
    }, []);

    // Host is ownerAccountId, not in groupOrganizers table.
    const updated = await repo.updateTrainingResult("tr_1", "acc_host", {
      scorePrimary: 30,
      scoreSecondary: null,
      metricValue: 30,
      notes: "updated by host",
      recordedAt: fixedNow(),
    });
    expect(updated?.scorePrimary).toBe(30);

    const deleted = await repo.deleteTrainingResult("tr_1", "acc_host");
    expect(deleted).toBe(true);
  });

  it("rolls back guest creation when SessionAdminService.addGuest fails to save attendance", async () => {
    const repo = new InMemoryRepositories({
      groups: [{ id: "grp_1", name: "Club", createdAt: fixedNow(), isPublic: true }],
      sessions: [{
        id: "ses_1",
        groupId: "grp_1",
        courtCount: 1,
        status: "active",
        currentRoundNumber: 0,
        startedAt: fixedNow(),
        endedAt: null,
        version: 1,
        type: "regular",
        name: null,
      }],
    });
    vi.spyOn(repo, "saveAttendance").mockRejectedValueOnce(new Error("attendance write failed"));

    const service = new SessionAdminService(repo, {
      now: fixedNow,
      nextId: (kind) => `${kind}_1`,
      nextSeed: () => 42,
      nextRecordId: (prefix) => `${prefix}_guest1`,
    });

    const session = (await repo.getSession("ses_1"))!;
    await expect(
      service.addGuest(session, { name: "Orphan Guest", gender: null, initialRating: 1000 }),
    ).rejects.toThrow("attendance write failed");

    // Rolled back: no orphaned guest left on the roster.
    expect(await repo.listPlayers("grp_1", { includeInactive: true })).toHaveLength(0);
  });

  it("rolls back RosterService.updatePlayer starting rating changes when rating write fails", async () => {
    const repo = new InMemoryRepositories({
      groups: [{ id: "grp_1", name: "Club", createdAt: fixedNow(), isPublic: true }],
      players: [
        { id: "p_guest", groupId: "grp_1", name: "Guest", initialRating: 1000, rating: 1000, ratedGamesPlayed: 0, active: true, accountId: null, initialRatingEdited: false },
      ],
    });
    vi.spyOn(repo, "setStartingRating").mockRejectedValueOnce(new Error("rating update failed"));

    const service = new RosterService(repo, { nextId: (prefix) => `${prefix}_1` });
    await expect(
      service.updatePlayer({
        groupId: "grp_1",
        playerId: "p_guest",
        initialRating: 1200,
        confirmInitialRating: 1200,
      }),
    ).rejects.toThrow("rating update failed");

    const after = (await repo.listPlayers("grp_1", { includeInactive: true }))[0];
    expect(after.initialRatingEdited).toBe(false);
    expect(after.initialRating).toBe(1000);
  });

  it("wraps TrainingService.updateResult and PlayerAccountService.updateUiPreferences in transactions", async () => {
    const repo = new InMemoryRepositories({
      playerAccounts: [
        { id: "acc_1", username: "player1", name: "Player One", isPublic: true, passwordHash: "h", skillLevel: "intermediate", initialRating: 1200, createdAt: fixedNow() },
      ],
    });
    const txSpy = vi.spyOn(repo, "transaction");

    const accountService = new PlayerAccountService(repo, {
      now: fixedNow,
      nextId: (prefix) => `${prefix}_1`,
      passwords: { hash: async (p) => p, matches: async () => true },
    });
    await accountService.updateUiPreferences("acc_1", { onboardingStatus: "completed" });
    expect(txSpy).toHaveBeenCalledTimes(1);

    const trainingService = new TrainingService(repo, {
      now: fixedNow,
      nextId: (prefix) => `${prefix}_1`,
    });
    const challenges = await repo.listChallengeTemplates();
    const solo = challenges.find((c) => c.participantFormat !== "group")!;
    await trainingService.addDrillToPersonalPlan("acc_1", solo.id);
    expect(txSpy).toHaveBeenCalledTimes(2);
  });
});
