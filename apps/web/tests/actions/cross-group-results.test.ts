import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { cancelMatchAction, recordResultAction } from "@/app/actions/results";
import { setTestDependencies } from "@/lib/server/dependencies";
import { InMemoryRepositories } from "@/test-support/in-memory-repositories";

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

let signedInAs: string | null = null;
vi.mock("@/app/actions/action-context", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/app/actions/action-context")>();
  return {
    ...actual,
    getActivePlayerAccountId: async () => signedInAs,
    requireOrganizer: async (groupId: string) => {
      if (signedInAs && (await actual.getActionRepository().isGroupOrganizer(groupId, signedInAs))) return null;
      throw new Error("Not authorized");
    },
  };
});

const NOW = new Date("2026-12-01T12:00:00Z");
const ids = ["p1", "p2", "p3", "p4"];

describe.each(["active", "completed"] as const)("scores in a group's %s session", (status) => {
  let repository: InMemoryRepositories;

  beforeEach(() => {
    repository = new InMemoryRepositories({
      groups: [
        { id: "grp_real", name: "Real", createdAt: NOW, ownerAccountId: "acc_host" },
        { id: "grp_other", name: "Other", createdAt: NOW, ownerAccountId: "acc_other" },
      ],
      players: ids.map((id) => ({ id, groupId: "grp_real", name: id, initialRating: 1000, rating: 1000, ratedGamesPlayed: 0, active: true })),
      sessions: [{ id: "ses_1", groupId: "grp_real", status, courtCount: 1, currentRoundNumber: 1, version: 1, startedAt: NOW, endedAt: status === "completed" ? NOW : null }],
      rounds: [{
        id: "rnd_1", sessionId: "ses_1", roundNumber: 1, status: status === "completed" ? "completed" : "started", seed: 1,
        scoreBreakdown: { playingTime: 0, consecutiveSit: 0, partnerRepeat: 0, skillBalance: 0, opponentRepeat: 0, tieBreak: 0, total: 0 },
        createdAt: NOW, startedAt: NOW, completedAt: null, version: 1,
      }],
      matches: [{ id: "m_1", roundId: "rnd_1", courtNumber: 1, team1Score: null, team2Score: null, status: "pending", completedAt: null, version: 1 }],
      matchPlayers: ids.map((playerId, i) => ({ matchId: "m_1", playerId, team: i < 2 ? 1 as const : 2 as const, ratingBefore: 1000, ratingAfter: null })),
    });
    setTestDependencies({ repository });
  });
  afterEach(() => setTestDependencies(null));

  const score = (groupId: string) =>
    recordResultAction({ groupId, matchId: "m_1", team1Score: 11, team2Score: 2, matchVersion: 1, idempotencyKey: "score-key-1" });
  const cancel = (groupId: string) => cancelMatchAction({ groupId, matchId: "m_1", idempotencyKey: "cancel-key-1" });

  it("can't be recorded or cancelled by another group's organizer", async () => {
    signedInAs = "acc_other";
    for (const attempt of [score, cancel]) {
      expect(await attempt("grp_other")).toMatchObject({ ok: false, error: "Match not found." });
      expect((await attempt("grp_real")).ok).toBe(false);
    }
    expect(await repository.getMatch("m_1")).toMatchObject({ status: "pending", team1Score: null, version: 1 });
    expect(repository.state.players.every((p) => p.rating === 1000)).toBe(true);
  });

  it("can be recorded and cancelled by the group's own organizer", async () => {
    signedInAs = "acc_host";
    expect(await score("grp_real")).toMatchObject({ ok: true, data: { status: "completed", team1Score: 11 } });
    expect(await cancel("grp_real")).toMatchObject({ ok: true, data: { status: "cancelled" } });
  });
});
