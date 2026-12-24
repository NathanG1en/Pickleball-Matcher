import { describe, expect, it } from "vitest";
import { checkGameEntry, findDuplicateGame, optimisticGame, unratedMatchPlayers } from "@/lib/open-play/game-entry";
import type { OpenPlayGame } from "@/lib/open-play/open-play-games";

const everyone = () => true;

describe("checkGameEntry", () => {
  it("accepts a full game with two different scores", () => {
    expect(checkGameEntry(["a", "b"], ["c", "d"], "11", "7", everyone)).toEqual({ ok: true, team1Score: 11, team2Score: 7 });
  });

  it("checks slots, repeats, presence and scores in that order", () => {
    expect(checkGameEntry(["a", ""], ["a", "a"], "x", "x", () => false)).toEqual({
      ok: false,
      error: "Please select all players for both teams.",
    });
    expect(checkGameEntry(["a", "b"], ["a", "d"], "x", "x", () => false)).toEqual({
      ok: false,
      error: "A player cannot be selected more than once in the same game.",
    });
    expect(checkGameEntry(["a"], ["b"], "x", "x", (id) => id !== "b")).toEqual({
      ok: false,
      error: "All players in a game must be currently checked in to the open play session.",
    });
    expect(checkGameEntry(["a"], ["b"], "-1", "4", everyone)).toEqual({
      ok: false,
      error: "Please enter valid scores (non-negative whole numbers).",
    });
    expect(checkGameEntry(["a"], ["b"], "", "4", everyone).ok).toBe(false);
    expect(checkGameEntry(["a"], ["b"], "9", "9", everyone)).toEqual({
      ok: false,
      error: "Scores cannot be tied. Enter two different scores.",
    });
  });
});

function game(id: string, team1: string[], team2: string[], s1: number | null, s2: number | null, status = "completed"): OpenPlayGame {
  return {
    id,
    sessionId: "s1",
    courtNumber: 1,
    status,
    team1Score: s1,
    team2Score: s2,
    completedAt: null,
    version: 1,
    rated: true,
    team1PlayerIds: team1,
    team2PlayerIds: team2,
  } as unknown as OpenPlayGame;
}

describe("findDuplicateGame", () => {
  const games = [
    game("g1", ["a", "b"], ["c", "d"], 11, 5),
    game("g2", ["a", "b"], ["c", "d"], 11, 3, "cancelled"),
    game("g3", ["a", "b"], ["c", "d"], 11, 3),
  ];

  it("finds the first completed game with the same players and score, swapped teams included", () => {
    const hit = findDuplicateGame({ team1PlayerIds: ["d", "c"], team2PlayerIds: ["b", "a"], team1Score: 3, team2Score: 11 }, games);
    expect(hit?.game.id).toBe("g3");
    expect(hit?.gameNumber).toBe(3);
  });

  it("returns null when no game matches", () => {
    expect(findDuplicateGame({ team1PlayerIds: ["a", "b"], team2PlayerIds: ["c", "d"], team1Score: 11, team2Score: 9 }, games)).toBeNull();
  });
});

describe("optimistic records", () => {
  it("rates only doubles and gives each player their team", () => {
    const when = new Date("2026-12-23T10:00:00Z");
    expect(optimisticGame("opt-1", "s1", ["a", "b"], ["c", "d"], 11, 4, when).rated).toBe(true);
    expect(optimisticGame("opt-1", "s1", ["a"], ["c", "d"], 11, 4, when).rated).toBe(false);
    expect(unratedMatchPlayers("m1", ["a"], ["c", "d"])).toEqual([
      { matchId: "m1", playerId: "a", team: 1, ratingBefore: null, ratingAfter: null },
      { matchId: "m1", playerId: "c", team: 2, ratingBefore: null, ratingAfter: null },
      { matchId: "m1", playerId: "d", team: 2, ratingBefore: null, ratingAfter: null },
    ]);
  });
});
