import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  addOpenPlayGuestAction,
  deleteOpenPlayGameAction,
  submitOpenPlayGameAction,
  updateOpenPlayGameAction,
} from "@/app/actions/open-play";
import { startSessionAction } from "@/app/actions/sessions";
import { setActionRepository } from "@/app/actions/action-context";
import { OPEN_PLAY_INACTIVITY_TIMEOUT_MS } from "@/lib/sessions/open-play-auto-close";
import { InMemoryRepositories } from "@/test-support/in-memory-repositories";
import type { MatchRecord, PlayerRecord, SessionRecord } from "@/lib/domain/types";

/**
 * #225: every open play change is one transaction that checks and writes together. Each test
 * here fails on the code before #225.
 */

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

let mockActiveAccountId: string | null = "acc-host";

vi.mock("@/app/actions/action-context", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/app/actions/action-context")>();
  return {
    ...actual,
    requireOrganizer: vi.fn(async () => null),
    getActivePlayerAccountId: vi.fn(async () => mockActiveAccountId),
  };
});

vi.mock("@/lib/auth/guest-session", () => ({ getGuestPlayerIdForGroup: vi.fn(async () => null) }));

const NOW = Date.now();

const player = (id: string, groupId: string, accountId: string | null): PlayerRecord => ({
  id, groupId, name: id, initialRating: 1000, rating: 1000, ratedGamesPlayed: 0, active: true, accountId,
});

const openPlay = (id: string, groupId: string, startedAt: Date): SessionRecord => ({
  id, groupId, courtCount: 1, courtPlayerCounts: [4], status: "active", currentRoundNumber: 1,
  startedAt, endedAt: null, version: 1, type: "open_play",
});

describe("open play changes are single transactions (#225)", () => {
  let repository: InMemoryRepositories;

  beforeEach(async () => {
    mockActiveAccountId = "acc-host";
    const g1Players = ["host", "b", "c", "d"].map((name) => player(`g1-${name}`, "g1", name === "host" ? "acc-host" : null));
    const g2Players = ["host", "b", "c", "d"].map((name) => player(`g2-${name}`, "g2", name === "host" ? "acc-other-host" : null));
    repository = new InMemoryRepositories({
      groups: [
        { id: "g1", name: "Home Club", createdAt: new Date(NOW), ownerAccountId: "acc-host" },
        { id: "g2", name: "Other Club", createdAt: new Date(NOW), ownerAccountId: "acc-other-host" },
      ],
      players: [...g1Players, ...g2Players],
    });
    for (const [sessionId, groupId, players] of [["s1", "g1", g1Players], ["s2", "g2", g2Players]] as const) {
      await repository.insertSession(
        openPlay(sessionId, groupId, new Date(NOW - 60_000)),
        players.map((p) => ({ sessionId, playerId: p.id, joinedRound: 1, leftRound: null, joinedAt: new Date(NOW - 60_000), leftAt: null })),
      );
    }
    // A game in the other group's session.
    await repository.insertStartedRound({
      round: {
        id: "s2-round", sessionId: "s2", roundNumber: 1, status: "started", seed: 1,
        scoreBreakdown: { playingTime: 0, consecutiveSit: 0, partnerRepeat: 0, skillBalance: 0, opponentRepeat: 0, tieBreak: 0, total: 0 },
        createdAt: new Date(NOW - 60_000), startedAt: new Date(NOW - 60_000), completedAt: null, version: 1,
      },
      matches: [],
      matchPlayers: [],
      sits: [],
    });
    const foreign: MatchRecord = {
      id: "g2-game", roundId: "s2-round", courtNumber: 1, status: "completed", team1Score: 11, team2Score: 4,
      completedAt: new Date(NOW - 30_000), version: 1, rated: true,
    };
    await repository.insertMatch(foreign, ["g2-host", "g2-b", "g2-c", "g2-d"].map((playerId, i) => ({
      matchId: foreign.id, playerId, team: (i < 2 ? 1 : 2) as 1 | 2, ratingBefore: null, ratingAfter: null,
    })));
    setActionRepository(repository);
  });

  it("adds a guest to the roster only if their check-in is saved too", async () => {
    vi.spyOn(repository, "saveAttendance").mockRejectedValueOnce(new Error("connection lost"));

    const result = await addOpenPlayGuestAction({ groupId: "g1", sessionId: "s1", guestName: "Walk-in Wes" });

    expect(result.ok).toBe(false);
    expect((await repository.listPlayers("g1", { includeInactive: true })).map((p) => p.name)).not.toContain("Walk-in Wes");
  });

  it("will not edit a game from another group's session", async () => {
    const result = await updateOpenPlayGameAction({
      groupId: "g1", sessionId: "s1", matchId: "g2-game",
      team1PlayerIds: ["g1-host", "g1-b"], team2PlayerIds: ["g1-c", "g1-d"], team1Score: 0, team2Score: 11,
    });

    expect(result).toEqual({ ok: false, error: "Match not found." });
    expect(await repository.getMatch("g2-game")).toMatchObject({ team1Score: 11, team2Score: 4, version: 1 });
  });

  it("will not delete a game from another group's session", async () => {
    const result = await deleteOpenPlayGameAction({ groupId: "g1", sessionId: "s1", matchId: "g2-game" });

    // Answered like a game that is already gone, so the id reveals nothing.
    expect(result).toEqual({ ok: true, data: { id: "g2-game" } });
    expect(await repository.getMatch("g2-game")).not.toBeNull();
  });

  it("only lets people who can open a running session log games in it", async () => {
    mockActiveAccountId = "acc-stranger";

    const result = await submitOpenPlayGameAction({
      groupId: "g1", sessionId: "s1",
      team1PlayerIds: ["g1-host", "g1-b"], team2PlayerIds: ["g1-c", "g1-d"], team1Score: 11, team2Score: 7,
    });

    expect(result).toEqual({ ok: false, error: "Open play session not found." });
    expect((await repository.listStartedRounds("s1")).flatMap((r) => r.matches)).toHaveLength(0);
  });

  it("still lets a member log a game in a running session", async () => {
    const result = await submitOpenPlayGameAction({
      groupId: "g1", sessionId: "s1",
      team1PlayerIds: ["g1-host", "g1-b"], team2PlayerIds: ["g1-c", "g1-d"], team1Score: 11, team2Score: 7,
    });

    expect(result.ok).toBe(true);
    expect((await repository.listStartedRounds("s1")).flatMap((r) => r.matches)).toHaveLength(1);
  });

  it("closes a stale open play session only if the new session is saved too", async () => {
    // s1 has had no game for longer than the inactivity window.
    const stale = await repository.getSession("s1");
    await repository.updateSession({ ...stale!, startedAt: new Date(NOW - OPEN_PLAY_INACTIVITY_TIMEOUT_MS - 60 * 60_000), version: stale!.version + 1 });
    vi.spyOn(repository, "insertSession").mockRejectedValueOnce(new Error("connection lost"));

    const result = await startSessionAction({
      groupId: "g1", courtCount: 1, playerIds: ["g1-host", "g1-b", "g1-c", "g1-d"],
      idempotencyKey: "22222222-2222-4222-8222-222222222222",
    });

    expect(result.ok).toBe(false);
    expect((await repository.getSession("s1"))?.status).toBe("active");
  });
});
