import { describe, expect, it } from "vitest";

import type { AttendanceRecord, MatchRecord, RoundProposal, StartedRoundRecord } from "@/lib/domain/types";
import {
  addPickupMatch,
  addSitOut,
  cancelMatch,
  clampAttendanceToRound,
  completeRound,
  draftsAfterServerUpdate,
  matchesUpdatedOnServer,
  optimisticNextRound,
  reconcileServerRounds,
  recordScores,
  removeRound,
  replaceAdvancedRounds,
  updateAttendance,
  updateSitsForAttendance,
  withDraftScore,
  withoutDrafts,
} from "@/lib/rounds/round-updates";

const sessionId = "ses_1";
const t = (minute: number) => new Date(Date.UTC(2026, 0, 1, 10, minute));
const breakdown = { playingTime: 0, consecutiveSit: 0, partnerRepeat: 0, skillBalance: 0, opponentRepeat: 0, tieBreak: 0, total: 0 };

function match(id: string, roundId: string, overrides: Partial<MatchRecord> = {}): MatchRecord {
  return { id, roundId, courtNumber: 1, team1Score: null, team2Score: null, status: "pending", completedAt: null, version: 1, ...overrides };
}

function round(n: number, matches: MatchRecord[], overrides: Partial<StartedRoundRecord["round"]> = {}, sits: string[] = []): StartedRoundRecord {
  const id = `r${n}`;
  return {
    round: { id, sessionId, roundNumber: n, status: "started", seed: n, scoreBreakdown: breakdown, createdAt: t(n), startedAt: t(n), completedAt: null, version: 1, ...overrides },
    matches,
    matchPlayers: matches.flatMap((m) => [
      { matchId: m.id, playerId: `${m.id}_a`, team: 1 as const, ratingBefore: null, ratingAfter: null },
      { matchId: m.id, playerId: `${m.id}_b`, team: 2 as const, ratingBefore: null, ratingAfter: null },
    ]),
    sits: sits.map((playerId) => ({ roundId: id, playerId })),
  };
}

const twoRounds = () => [
  round(1, [match("m1", "r1", { status: "completed", team1Score: 11, team2Score: 4, completedAt: t(5), version: 2 })], { status: "completed", completedAt: t(9) }),
  round(2, [match("m2", "r2"), match("m3", "r2", { courtNumber: 2 })]),
];

describe("recordScores", () => {
  it("completes each match with its score and bumps its version", () => {
    const rounds = twoRounds();
    const next = recordScores(rounds, [{ matchId: "m2", team1Score: 11, team2Score: 9 }]);
    expect(next[1].matches[0]).toEqual({ ...rounds[1].matches[0], status: "completed", team1Score: 11, team2Score: 9, version: 2 });
    expect(next[1].matches[1]).toBe(rounds[1].matches[1]);
    expect(rounds[1].matches[0].status).toBe("pending");
  });

  it("leaves completion times alone without a clock", () => {
    const next = recordScores(twoRounds(), [{ matchId: "m1", team1Score: 9, team2Score: 11 }]);
    expect(next[0].matches[0].completedAt).toEqual(t(5));
    expect(next[1].matches[0].completedAt).toBeNull();
  });

  it("with a clock, prefers the server's time, then the match's own, then now", () => {
    const now = t(50);
    const next = recordScores(
      twoRounds(),
      [
        { matchId: "m1", team1Score: 9, team2Score: 11 },
        { matchId: "m2", team1Score: 11, team2Score: 2, completedAt: t(20) },
        { matchId: "m3", team1Score: 11, team2Score: 3, completedAt: null },
      ],
      now,
    );
    expect(next[0].matches[0].completedAt).toEqual(t(5));
    expect(next[1].matches[0].completedAt).toEqual(t(20));
    expect(next[1].matches[1].completedAt).toEqual(now);
  });
});

describe("cancelMatch and completeRound", () => {
  it("cancels one match and bumps its version", () => {
    const next = cancelMatch(twoRounds(), "m3");
    expect(next[1].matches[1]).toMatchObject({ status: "cancelled", version: 2 });
    expect(next[1].matches[0].status).toBe("pending");
  });

  it("completes one round at the given time and bumps its version", () => {
    const next = completeRound(twoRounds(), "r2", t(2));
    expect(next[1].round).toMatchObject({ status: "completed", completedAt: t(2), version: 2 });
    expect(next[0].round.version).toBe(1);
  });
});

describe("drafts", () => {
  it("drops the given drafts and leaves the rest", () => {
    const drafts = { m2: { team1: "11", team2: "" }, m3: { team1: "", team2: "5" } };
    expect(withoutDrafts(drafts, ["m2", "zz"])).toEqual({ m3: { team1: "", team2: "5" } });
    expect(drafts).toHaveProperty("m2");
  });

  it("starts a new draft from the saved score and edits an existing one", () => {
    const saved = { id: "m1", team1Score: 11, team2Score: 4 };
    expect(withDraftScore({}, saved, "team2", "6")).toEqual({ m1: { team1: "11", team2: "6" } });
    expect(withDraftScore({}, { id: "m2", team1Score: null, team2Score: null }, "team1", "3")).toEqual({ m2: { team1: "3", team2: "" } });
    expect(withDraftScore({ m1: { team1: "8", team2: "6" } }, saved, "team1", "9")).toEqual({ m1: { team1: "9", team2: "6" } });
  });

  it("clears drafts of matches someone else saved, and keeps the same object otherwise", () => {
    const before = twoRounds();
    const after = recordScores(before, [{ matchId: "m2", team1Score: 11, team2Score: 0 }]);
    expect(matchesUpdatedOnServer(before, after)).toEqual(["m2"]);

    const drafts = { m2: { team1: "1", team2: "2" }, m3: { team1: "3", team2: "4" } };
    expect(draftsAfterServerUpdate(drafts, before, after)).toEqual({ m3: { team1: "3", team2: "4" } });
    const untouched = { m3: { team1: "3", team2: "4" } };
    expect(draftsAfterServerUpdate(untouched, before, after)).toBe(untouched);
    expect(draftsAfterServerUpdate(drafts, before, before)).toBe(drafts);
  });
});

describe("reconcileServerRounds", () => {
  it("keeps a match finished, cancelled or being saved here while the server still has it pending", () => {
    const server = twoRounds();
    const local = cancelMatch(recordScores(server, [{ matchId: "m2", team1Score: 11, team2Score: 7 }]), "m3");
    const merged = reconcileServerRounds(server, local, new Set());
    expect(merged[1].matches.map((m) => m.status)).toEqual(["completed", "cancelled"]);

    const saving = reconcileServerRounds(server, server.map((sr) => ({ ...sr, matches: sr.matches.map((m) => ({ ...m, version: 9 })) })), new Set(["m2"]));
    expect(saving[1].matches[0].version).toBe(9);
    expect(saving[1].matches[1].version).toBe(1);
  });

  it("takes the server's match once it is no longer pending, and finds a local match moved to another round", () => {
    const server = recordScores(twoRounds(), [{ matchId: "m2", team1Score: 3, team2Score: 11 }]);
    const local = recordScores(twoRounds(), [{ matchId: "m2", team1Score: 11, team2Score: 3 }]);
    expect(reconcileServerRounds(server, local, new Set())[1].matches[0].team1Score).toBe(3);

    const moved = [round(1, []), round(2, [match("m9", "r2")])];
    const localElsewhere = [round(1, [match("m9", "r1", { status: "cancelled" })]), round(2, [])];
    expect(reconcileServerRounds(moved, localElsewhere, new Set())[1].matches[0].status).toBe("cancelled");
  });
});

describe("addPickupMatch", () => {
  const pickup = match("p1", "r2", { courtNumber: 3, status: "completed", team1Score: 11, team2Score: 8, completedAt: t(30) });
  const players = [{ matchId: "p1", playerId: "x", team: 1 as const, ratingBefore: null, ratingAfter: null }];

  it("adds the game to its round, replacing an earlier copy", () => {
    const once = addPickupMatch(twoRounds(), pickup, players, sessionId, t(59));
    expect(once.addedRound).toBe(false);
    const twice = addPickupMatch(once.rounds, { ...pickup, team1Score: 4 }, players, sessionId, t(59));
    expect(twice.rounds[1].matches.filter((m) => m.id === "p1")).toEqual([{ ...pickup, team1Score: 4 }]);
    expect(twice.rounds[1].matchPlayers.filter((mp) => mp.matchId === "p1")).toHaveLength(1);
  });

  it("adds a completed round of its own when the game's round isn't on screen", () => {
    const { rounds, addedRound } = addPickupMatch([], { ...pickup, roundId: "new" }, players, sessionId, t(59));
    expect(addedRound).toBe(true);
    expect(rounds[0].round).toMatchObject({ id: "new", sessionId, roundNumber: 1, status: "completed", completedAt: t(30), startedAt: t(30), version: 1 });
    expect(addPickupMatch([], { ...pickup, roundId: "new", completedAt: null }, players, sessionId, t(59)).rounds[0].round.completedAt).toEqual(t(59));
    expect(addPickupMatch([], { ...pickup, roundId: "new", completedAt: "2026-01-01T10:07:00.000Z" as unknown as Date }, players, sessionId, t(59)).rounds[0].round.completedAt).toEqual(t(7));
  });
});

describe("advancing rounds", () => {
  const proposal: RoundProposal = {
    seed: 77, score: 0, scoreBreakdown: breakdown, sitting: ["s1"],
    courts: [{ courtNumber: 1, team1: ["a", "b"], team2: ["c", "d"] }, { courtNumber: 2, team1: ["e"], team2: ["f", "g"] }],
  };

  it("builds the next round the proposal will start, with placeholder ids", () => {
    const latest = twoRounds()[1];
    const next = optimisticNextRound(proposal, sessionId, latest);
    expect(next.round).toMatchObject({ id: "temp_round_ses_1_3_77", roundNumber: 3, status: "started", seed: 77, startedAt: latest.round.createdAt });
    expect(next.matches.map((m) => [m.id, m.courtNumber, m.rated])).toEqual([["temp_match_ses_1_3_0", 1, true], ["temp_match_ses_1_3_1", 2, false]]);
    expect(next.matchPlayers.filter((mp) => mp.matchId === "temp_match_ses_1_3_1").map((mp) => [mp.playerId, mp.team])).toEqual([["e", 1], ["f", 2], ["g", 2]]);
    expect(next.sits).toEqual([{ roundId: "temp_round_ses_1_3_77", playerId: "s1" }]);
  });

  it("swaps the latest and optimistic rounds for the server's once it has advanced", () => {
    const rounds = twoRounds();
    const latest = rounds[1];
    const withOptimistic = [...completeRound(rounds, "r2", t(2)), optimisticNextRound(proposal, sessionId, latest)];
    const completed = { ...latest.round, status: "completed" as const, version: 5 };
    const started = round(3, [match("m4", "r3")]);
    const next = replaceAdvancedRounds(withOptimistic, latest, completed, started, [{ matchId: "m3", team1Score: 11, team2Score: 1 }]);
    expect(next.map((r) => r.round.id)).toEqual(["r1", "r2", "r3"]);
    expect(next[1].round).toBe(completed);
    expect(next[1].matches[1]).toMatchObject({ status: "completed", team1Score: 11, version: 2, completedAt: null });
    expect(next[2]).toBe(started);
  });

  it("removes a round and pulls attendance back to the round that follows", () => {
    expect(removeRound(twoRounds(), "r2").map((r) => r.round.id)).toEqual(["r1"]);
    const attendance: AttendanceRecord[] = [
      { sessionId, playerId: "a", joinedRound: 1, leftRound: null },
      { sessionId, playerId: "b", joinedRound: 3, leftRound: 4 },
    ];
    expect(clampAttendanceToRound(attendance, 2)).toEqual([
      { sessionId, playerId: "a", joinedRound: 1, leftRound: null },
      { sessionId, playerId: "b", joinedRound: 2, leftRound: 2 },
    ]);
  });
});

describe("attendance during a round", () => {
  it("adds a sit-out once", () => {
    const once = addSitOut(twoRounds(), "r2", "z");
    expect(once[1].sits).toEqual([{ roundId: "r2", playerId: "z" }]);
    expect(addSitOut(once, "r2", "z")[1].sits).toHaveLength(1);
    expect(once[0].sits).toEqual([]);
  });

  it("sits out an arriving player who isn't in a game, and frees a leaving one who joins later", () => {
    const rounds = twoRounds();
    expect(updateSitsForAttendance(rounds, "r2", "z", false, undefined)[1].sits).toEqual([{ roundId: "r2", playerId: "z" }]);
    expect(updateSitsForAttendance(rounds, "r2", "m2_a", false, undefined)[1].sits).toEqual([]);

    const sitting = addSitOut(rounds, "r2", "late");
    const later = { sessionId, playerId: "late", joinedRound: 3, leftRound: null };
    expect(updateSitsForAttendance(sitting, "r2", "late", true, later)[1].sits).toEqual([]);
    expect(updateSitsForAttendance(sitting, "r2", "late", true, { ...later, joinedRound: 2 })[1].sits).toHaveLength(1);
  });

  it("records arrivals and departures from the next round", () => {
    const attendance: AttendanceRecord[] = [
      { sessionId, playerId: "here", joinedRound: 1, leftRound: null },
      { sessionId, playerId: "gone", joinedRound: 1, leftRound: 2 },
    ];
    expect(updateAttendance(attendance, sessionId, "new", false, 2).at(-1)).toEqual({ sessionId, playerId: "new", joinedRound: 3, leftRound: null });
    expect(updateAttendance(attendance, sessionId, "new", true, 2).at(-1)).toEqual({ sessionId, playerId: "new", joinedRound: 3, leftRound: 3 });
    expect(updateAttendance(attendance, sessionId, "here", false, 2)[0]).toEqual({ sessionId, playerId: "here", joinedRound: 1, leftRound: null });
    expect(updateAttendance(attendance, sessionId, "gone", false, 2)[1]).toEqual({ sessionId, playerId: "gone", joinedRound: 3, leftRound: null });
    expect(updateAttendance(attendance, sessionId, "here", true, 2)[0]).toEqual({ sessionId, playerId: "here", joinedRound: 1, leftRound: 3 });
  });
});
