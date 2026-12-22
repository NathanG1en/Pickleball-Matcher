import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import * as actionContext from "@/app/actions/action-context";
import { GET } from "@/app/api/groups/[groupId]/sessions/[sessionId]/open-play-sync/route";
import { InMemoryRepositories } from "@/test-support/in-memory-repositories";

vi.mock("@/app/actions/action-context", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/app/actions/action-context")>();
  return { ...actual, getActivePlayerAccountId: vi.fn(async () => "acc_member"), getActiveGuestPlayerId: vi.fn(async () => null) };
});

const player = (id: string, accountId: string | null) => ({
  id, groupId: "grp_1", name: id, initialRating: 1000, rating: 1000, ratedGamesPlayed: 0, active: true, accountId,
});
const params = { params: Promise.resolve({ groupId: "grp_1", sessionId: "ses_1" }) };
const poll = (stamp?: string) =>
  GET(new NextRequest(`http://localhost/api/groups/grp_1/sessions/ses_1/open-play-sync${stamp ? `?stamp=${stamp}` : ""}`), params);

describe("Open Play sync only loads the full round history when something changed (#234)", () => {
  let repo: InMemoryRepositories;

  beforeEach(async () => {
    const now = new Date();
    repo = new InMemoryRepositories({
      groups: [{ id: "grp_1", name: "Live Sync Group", createdAt: now, ownerAccountId: "acc_host" }],
      players: [player("ply_member", "acc_member"), player("ply_b", null), player("ply_c", null), player("ply_d", null)],
    });
    await repo.insertSession(
      { id: "ses_1", groupId: "grp_1", courtCount: 1, courtPlayerCounts: [4], status: "active", currentRoundNumber: 1,
        startedAt: now, endedAt: null, version: 1, type: "open_play" },
      ["ply_member", "ply_b", "ply_c", "ply_d"].map((playerId) => ({ sessionId: "ses_1", playerId, joinedRound: 1, leftRound: null })),
    );
    await repo.insertStartedRound({
      round: { id: "rnd_1", sessionId: "ses_1", roundNumber: 1, status: "started", seed: 1,
        scoreBreakdown: { playingTime: 0, consecutiveSit: 0, partnerRepeat: 0, skillBalance: 0, opponentRepeat: 0, tieBreak: 0, total: 0 },
        createdAt: now, startedAt: now, completedAt: null, version: 1 },
      matches: [{ id: "mat_1", roundId: "rnd_1", courtNumber: 1, status: "completed", team1Score: 11, team2Score: 6, completedAt: now, version: 1, rated: true }],
      matchPlayers: [["ply_member", 1], ["ply_b", 1], ["ply_c", 2], ["ply_d", 2]].map(([playerId, team]) =>
        ({ matchId: "mat_1", playerId: playerId as string, team: team as 1 | 2, ratingBefore: null, ratingAfter: null })),
      sits: [],
    });
    actionContext.setActionRepository(repo);
  });
  afterEach(() => { actionContext.setActionRepository(null); vi.restoreAllMocks(); });

  it("answers an unchanged poll without loading the full history, and a changed one with the new state", async () => {
    const first = await (await poll()).json();
    expect(first).toMatchObject({ ok: true, unchanged: false });
    expect(first.data.startedRounds[0].matches[0]).toMatchObject({ id: "mat_1", team1Score: 11 });

    const fullHistory = vi.spyOn(repo, "listStartedRounds");
    const unchanged = await (await poll(first.stamp)).json();
    expect(unchanged).toEqual({ ok: true, unchanged: true, stamp: first.stamp });
    expect(fullHistory).not.toHaveBeenCalled();

    // Another device edits the score (written straight to state, independent of the update API).
    repo.state.matches = repo.state.matches.map((m) => (m.id === "mat_1" ? { ...m, team2Score: 9, version: m.version + 1 } : m));
    const changed = await (await poll(first.stamp)).json();
    expect(changed.unchanged).toBe(false);
    expect(changed.stamp).not.toBe(first.stamp);
    expect(changed.data.startedRounds[0].matches[0]).toMatchObject({ team2Score: 9 });
    expect(fullHistory).toHaveBeenCalledTimes(1);
  });
});
