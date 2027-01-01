import { describe, expect, it } from "vitest";

import type { AttendanceRecord, PlayerRecord, StartedRoundRecord } from "@/lib/domain/types";
import {
  buildSessionPlayerStats,
  formatElapsed,
  getSessionSummaryRellyPose,
  viewerSessionStat,
} from "@/lib/sessions/session-stats";

const groupId = "grp_1";
const sessionId = "ses_1";
const player = (id: string, name: string, active = true): PlayerRecord => ({
  id, groupId, name, active, initialRating: 1200, rating: 1200, ratedGamesPlayed: 0,
});
const players = [player("a", "Ava"), player("b", "Ben"), player("c", "Cat"), player("d", "Dov"), player("x", "Xeno", false)];
const present = (playerId: string): AttendanceRecord => ({ sessionId, playerId, joinedRound: 1, leftRound: null });
const breakdown = { playingTime: 0, consecutiveSit: 0, partnerRepeat: 0, skillBalance: 0, opponentRepeat: 0, tieBreak: 0, total: 0 };

function round(
  n: number,
  games: { id: string; t1: string[]; t2: string[]; score: [number, number] | null; status?: "completed" | "cancelled" | "pending" }[],
  sits: string[] = [],
): StartedRoundRecord {
  const roundId = `r${n}`;
  return {
    round: { id: roundId, sessionId, roundNumber: n, status: "completed", seed: n, scoreBreakdown: breakdown, createdAt: new Date(0), startedAt: new Date(0), completedAt: new Date(0), version: 1 },
    matches: games.map((g, i) => ({
      id: g.id, roundId, courtNumber: i + 1, team1Score: g.score?.[0] ?? null, team2Score: g.score?.[1] ?? null,
      status: g.status ?? "completed", completedAt: null, version: 1,
    })),
    matchPlayers: games.flatMap((g) => [
      ...g.t1.map((playerId) => ({ matchId: g.id, playerId, team: 1 as const, ratingBefore: null, ratingAfter: null })),
      ...g.t2.map((playerId) => ({ matchId: g.id, playerId, team: 2 as const, ratingBefore: null, ratingAfter: null })),
    ]),
    sits: sits.map((playerId) => ({ roundId, playerId })),
  };
}

describe("formatElapsed", () => {
  it.each([
    ["2026-01-01T10:00:00Z", "2026-01-01T10:00:10Z", "1m"],
    ["2026-01-01T10:00:00Z", "2026-01-01T10:44:40Z", "45m"],
    ["2026-01-01T10:00:00Z", "2026-01-01T11:00:00Z", "1h 0m"],
    ["2026-01-01T10:00:00Z", "2026-01-01T12:05:00Z", "2h 5m"],
    ["2026-01-01T10:00:00Z", "2026-01-01T09:00:00Z", "1m"],
  ])("%s to %s is %s", (start, end, expected) => {
    expect(formatElapsed(start, end)).toBe(expected);
    expect(formatElapsed(new Date(start), new Date(end))).toBe(expected);
  });
});

describe("buildSessionPlayerStats", () => {
  it("counts completed games only, treats a tie as neither win nor loss, and sorts by wins, win rate, name", () => {
    const rounds = [
      round(1, [{ id: "m1", t1: ["a", "b"], t2: ["c", "d"], score: [11, 5] }]),
      round(2, [
        { id: "m2", t1: ["a", "c"], t2: ["b", "d"], score: [9, 11] },
        { id: "m3", t1: ["a"], t2: ["b"], score: null, status: "cancelled" },
      ]),
      round(3, [{ id: "m4", t1: ["c"], t2: ["d"], score: [11, 11] }]),
      round(4, [{ id: "m5", t1: ["a"], t2: ["b"], score: null, status: "pending" }]),
    ];
    expect(buildSessionPlayerStats(players.slice(0, 4).map((p) => present(p.id)), players, rounds)).toEqual([
      { id: "b", name: "Ben", gamesPlayed: 2, wins: 2, losses: 0, winRate: 100 },
      { id: "a", name: "Ava", gamesPlayed: 2, wins: 1, losses: 1, winRate: 50 },
      { id: "d", name: "Dov", gamesPlayed: 3, wins: 1, losses: 1, winRate: 33 },
      { id: "c", name: "Cat", gamesPlayed: 3, wins: 0, losses: 2, winRate: 0 },
    ]);
  });

  it("includes those who only sat out or attended, skips attendees since removed, and keeps removed players who played", () => {
    const rounds = [round(1, [{ id: "m1", t1: ["a"], t2: ["x"], score: [11, 3] }], ["ghost"])];
    const stats = buildSessionPlayerStats([present("b"), present("x")], players, rounds);
    expect(stats.map((s) => [s.id, s.name, s.gamesPlayed])).toEqual([
      ["a", "Ava", 1],
      ["b", "Ben", 0],
      ["ghost", "ghost", 0],
      ["x", "Xeno", 1],
    ]);
  });

  it("leaves out an attendee removed from the roster who never played", () => {
    expect(buildSessionPlayerStats([present("x")], players, [])).toEqual([]);
  });
});

describe("viewerSessionStat", () => {
  const stats = [{ id: "a", name: "Ava", gamesPlayed: 1, wins: 1, losses: 0, winRate: 100 }];

  it("is null without a viewer", () => {
    expect(viewerSessionStat(stats, null, players)).toBeNull();
  });

  it("is the viewer's standings line", () => {
    expect(viewerSessionStat(stats, "a", players)).toBe(stats[0]);
  });

  it("is an empty record when the viewer took no part, named from the roster or 'You'", () => {
    expect(viewerSessionStat(stats, "b", players)).toEqual({ id: "b", name: "Ben", gamesPlayed: 0, wins: 0, losses: 0, winRate: 0 });
    expect(viewerSessionStat(stats, "nobody", players)?.name).toBe("You");
  });
});

describe("getSessionSummaryRellyPose", () => {
  it("waves when the viewer played no games", () => {
    expect(getSessionSummaryRellyPose({ wins: 0, losses: 0, gamesPlayed: 0 }, null)).toBe("wave");
    expect(getSessionSummaryRellyPose({ wins: 0, losses: 0, gamesPlayed: 0 }, { before: 1200, after: 1220 })).toBe("wave");
  });

  it("celebrates on a positive rating delta and looks tired on a negative rating delta", () => {
    expect(getSessionSummaryRellyPose({ wins: 1, losses: 1, gamesPlayed: 2 }, { before: 1200, after: 1218 })).toBe("celebrate");
    expect(getSessionSummaryRellyPose({ wins: 1, losses: 1, gamesPlayed: 2 }, { before: 1200, after: 1182 })).toBe("tired");
  });

  it("falls back to win/loss record when rating change is null or flat", () => {
    expect(getSessionSummaryRellyPose({ wins: 2, losses: 1, gamesPlayed: 3 }, null)).toBe("celebrate");
    expect(getSessionSummaryRellyPose({ wins: 1, losses: 2, gamesPlayed: 3 }, { before: 1200, after: 1200 })).toBe("tired");
    expect(getSessionSummaryRellyPose({ wins: 1, losses: 1, gamesPlayed: 2 }, null)).toBe("wave");
  });
});
