import { describe, expect, it } from "vitest";

import type { MatchPlayerRecord, PlayerRecord, SessionGame, SessionGameRecord } from "@/lib/domain/types";
import {
  duplicateGamePairs,
  filterGames,
  listOpenPlayGames,
  mergeServerGames,
  numberGames,
  openPlayStandings,
  sessionDuration,
  viewerStanding,
  viewerTimeRange,
} from "@/lib/open-play/open-play-games";

const sessionId = "ses_1";
const t = (minute: number) => new Date(Date.UTC(2026, 0, 1, 10, minute));

const player = (id: string, name: string): PlayerRecord => ({ id, groupId: "g", name, active: true, initialRating: 1200, rating: 1200, ratedGamesPlayed: 0 });
const players = [player("a", "Ann"), player("b", "Ben"), player("c", "Cal"), player("d", "Dee")];
const playerMap = new Map(players.map((p) => [p.id, p]));

const game = (id: string, t1: number | null, t2: number | null, status: SessionGameRecord["status"] = "completed"): SessionGameRecord => ({
  id, sessionId, courtNumber: 1, team1Score: t1, team2Score: t2, status, completedAt: status === "completed" ? t(5) : null, version: 1,
});
const sides = (matchId: string, team1: string[], team2: string[]): MatchPlayerRecord[] => [
  ...team1.map((playerId) => ({ matchId, playerId, team: 1 as const, ratingBefore: null, ratingAfter: null })),
  ...team2.map((playerId) => ({ matchId, playerId, team: 2 as const, ratingBefore: null, ratingAfter: null })),
];
const played = (record: SessionGameRecord, team1: string[] = [], team2: string[] = []): SessionGame => ({
  game: record, matchPlayers: sides(record.id, team1, team2),
});

const games = [
  played(game("g1", 11, 7), ["a", "b"], ["c", "d"]),
  played(game("g2", 7, 11), ["c", "d"], ["a", "b"]),
  played(game("g3", null, null, "cancelled")),
  played(game("g4", 11, 11), ["a"], ["zz"]),
  played(game("g5", null, null, "pending"), ["c"], ["d"]),
];

describe("mergeServerGames", () => {
  it("adds games recorded here but not yet on the server after the server's games", () => {
    const local = [played(game("g1", 11, 7), ["a"], ["b"]), played(game("local", 11, 3), ["c"], ["d"])];
    const server = [played(game("g1", 11, 7), ["a"], ["b"]), played(game("g2", 7, 11))];
    const merged = mergeServerGames(server, local);
    expect(merged.map((g) => g.game.id)).toEqual(["g1", "g2", "local"]);
    expect(merged[0]).toBe(server[0]);
  });

  it("keeps local games while the server has none, and returns the server's list when nothing is pending", () => {
    const local = [played(game("local", 11, 3))];
    expect(mergeServerGames([], local)).toEqual(local);
    const server: SessionGame[] = [];
    expect(mergeServerGames(server, [])).toBe(server);
  });
});

describe("listOpenPlayGames", () => {
  it("skips cancelled and deleted games and names each side, falling back to the id", () => {
    const listed = listOpenPlayGames(games, playerMap, new Set(["g2"]));
    expect(listed.map((g) => g.id)).toEqual(["g1", "g4", "g5"]);
    expect(listed[0]).toMatchObject({ team1PlayerIds: ["a", "b"], team2Names: ["Cal", "Dee"] });
    expect(listed[1].team2Names).toEqual(["zz"]);
  });
});

describe("numberGames and filterGames", () => {
  const numbered = numberGames(listOpenPlayGames(games, playerMap, new Set()));

  it("numbers games from 1 and keeps the numbers when filtering to the viewer's games", () => {
    expect(numbered.map((n) => n.gameNumber)).toEqual([1, 2, 3, 4]);
    expect(filterGames(numbered, "my_games", "c").map((n) => n.gameNumber)).toEqual([1, 2, 4]);
  });

  it("shows every game for All, or when signed out", () => {
    expect(filterGames(numbered, "all", "c")).toBe(numbered);
    expect(filterGames(numbered, "my_games", null)).toBe(numbered);
  });
});

describe("duplicateGamePairs", () => {
  it("flags the same players and score entered twice, ignoring unscored games", () => {
    const pairs = duplicateGamePairs(listOpenPlayGames(games, playerMap, new Set()));
    expect([...pairs.keys()]).toEqual(["g1", "g2"]);
    expect(pairs.get("g2")).toEqual({ matchId: "g2", duplicateOfGameNumber: 1, otherMatchId: "g1" });
  });
});

describe("openPlayStandings", () => {
  const completed = listOpenPlayGames(games, playerMap, new Set()).filter((g) => g.status === "completed");

  it("sorts by wins, then win rate, then name, and counts a tie as a loss", () => {
    const standings = openPlayStandings([], completed, playerMap);
    expect(standings.map((s) => [s.id, s.gamesPlayed, s.wins, s.losses, s.winRate])).toEqual([
      ["b", 2, 2, 0, 100],
      ["a", 3, 2, 1, 67],
      ["c", 2, 0, 2, 0],
      ["d", 2, 0, 2, 0],
      ["zz", 1, 0, 1, 0],
    ]);
  });

  it("includes checked-in players who haven't played", () => {
    const extra = player("e", "Eve");
    expect(openPlayStandings([extra], [], playerMap)).toEqual([{ id: "e", name: "e", gamesPlayed: 0, wins: 0, losses: 0, winRate: 0 }]);
  });
});

describe("viewerStanding", () => {
  const standings = openPlayStandings([], listOpenPlayGames(games, playerMap, new Set()).filter((g) => g.status === "completed"), playerMap);

  it("finds the viewer, gives an empty line to a viewer who didn't play, and none when signed out", () => {
    expect(viewerStanding(standings, "a", playerMap)?.wins).toBe(2);
    expect(viewerStanding(standings, "x", playerMap)).toEqual({ id: "x", name: "You", gamesPlayed: 0, wins: 0, losses: 0, winRate: 0 });
    expect(viewerStanding(standings, "b", new Map())?.name).toBe("Ben");
    expect(viewerStanding(standings, null, playerMap)).toBeNull();
  });
});

describe("sessionDuration and viewerTimeRange", () => {
  const ended = { startedAt: t(0), endedAt: t(95) };

  it("formats a finished session's length, and nothing while it runs", () => {
    expect(sessionDuration(ended)).toBe("1h 35m");
    expect(sessionDuration({ startedAt: t(0), endedAt: null })).toBeNull();
  });

  it("spans check-in to leaving, kept inside the session", () => {
    const attended = { sessionId, playerId: "a", joinedRound: 1, leftRound: 1, joinedAt: t(-30), leftAt: t(50) };
    expect(viewerTimeRange(ended, attended, "a", 0)).toEqual({ start: t(0), end: t(50), durationFormatted: "50m" });
    const late = { sessionId, playerId: "a", joinedRound: 1, leftRound: null, joinedAt: t(200) };
    expect(viewerTimeRange(ended, late, "a", 0)).toEqual({ start: t(95), end: t(95), durationFormatted: "1m" });
  });

  it("uses the whole session for someone who played without checking in", () => {
    expect(viewerTimeRange(ended, undefined, "a", 2)?.durationFormatted).toBe("1h 35m");
  });

  it("has no range while running, when signed out, or for someone who neither checked in nor played", () => {
    expect(viewerTimeRange({ startedAt: t(0), endedAt: null }, undefined, "a", 2)).toBeNull();
    expect(viewerTimeRange(ended, undefined, null, 2)).toBeNull();
    expect(viewerTimeRange(ended, undefined, "a", 0)).toBeNull();
  });
});
