import { describe, expect, it } from "vitest";

import type { AttendanceRecord, MatchRecord, RoundProposal, SessionRecord, StartedRoundRecord } from "@/lib/domain/types";
import { liveSessionReducer, type LiveSessionState } from "@/lib/rounds/live-session-reducer";

const sessionId = "ses_1";
const t = (minute: number) => new Date(Date.UTC(2026, 0, 1, 10, minute));
const breakdown = { playingTime: 0, consecutiveSit: 0, partnerRepeat: 0, skillBalance: 0, opponentRepeat: 0, tieBreak: 0, total: 0 };

const session: SessionRecord = { id: sessionId, groupId: "g1", courtCount: 2, status: "active", startedAt: t(0), endedAt: null, currentRoundNumber: 2, version: 5 };
const match = (id: string, roundId: string, overrides: Partial<MatchRecord> = {}): MatchRecord => ({
  id, roundId, courtNumber: 1, team1Score: null, team2Score: null, status: "pending", completedAt: null, version: 1, ...overrides,
});
const round = (n: number, matches: MatchRecord[], status: "started" | "completed" = "completed", players: string[][] = []): StartedRoundRecord => ({
  round: { id: `r${n}`, sessionId, roundNumber: n, status, seed: n, scoreBreakdown: breakdown, createdAt: t(n * 10), startedAt: t(n * 10), completedAt: status === "completed" ? t(n * 10 + 5) : null, version: 1 },
  matches,
  matchPlayers: matches.flatMap((m, i) => (players[i] ?? []).map((playerId, j) => ({ matchId: m.id, playerId, team: (j < 2 ? 1 : 2) as 1 | 2, ratingBefore: null, ratingAfter: null }))),
  sits: [],
});
const attendance: AttendanceRecord[] = [
  { sessionId, playerId: "a", joinedRound: 1, leftRound: null },
  { sessionId, playerId: "b", joinedRound: 1, leftRound: null },
];
const proposal: RoundProposal = { seed: 9, score: 0, scoreBreakdown: breakdown, courts: [{ courtNumber: 1, team1: ["a", "b"], team2: ["c", "d"] }], sitting: [] };

function state(overrides: Partial<LiveSessionState> = {}): LiveSessionState {
  return {
    session,
    rounds: [round(1, [match("m1", "r1", { status: "completed", team1Score: 11, team2Score: 3, version: 2 })]), round(2, [match("m2", "r2"), match("m3", "r2", { courtNumber: 2 })], "started", [["a", "b", "c", "d"]])],
    attendance,
    proposal: null,
    drafts: {},
    ...overrides,
  };
}

describe("liveSessionReducer", () => {
  it("takes the server's session, attendance and a fresh proposal as they arrive", () => {
    const next = { ...session, version: 9 };
    expect(liveSessionReducer(state(), { type: "serverSessionArrived", session: next }).session).toBe(next);
    expect(liveSessionReducer(state({ proposal }), { type: "serverProposalArrived" }).proposal).toBeNull();
    const nextAttendance = [attendance[0]];
    expect(liveSessionReducer(state(), { type: "serverAttendanceArrived", attendance: nextAttendance }).attendance).toBe(nextAttendance);
  });

  it("merges the server's rounds, keeping a match finished here and dropping drafts someone else saved", () => {
    const before = state().rounds;
    const server = before.map((sr) => ({ ...sr, matches: sr.matches.map((m) => (m.id === "m3" ? { ...m, status: "completed" as const, version: 2 } : m)) }));
    const local = state({
      rounds: before.map((sr) => ({ ...sr, matches: sr.matches.map((m) => (m.id === "m2" ? { ...m, status: "cancelled" as const } : m)) })),
      drafts: { m2: { team1: "1", team2: "2" }, m3: { team1: "3", team2: "4" } },
    });
    const next = liveSessionReducer(local, { type: "serverRoundsArrived", previous: before, rounds: server, savingMatchIds: new Set() });
    expect(next.rounds[1].matches.map((m) => m.status)).toEqual(["cancelled", "completed"]);
    expect(next.drafts).toEqual({ m2: { team1: "1", team2: "2" } });
  });

  it("keeps the drafts object when the server's rounds change no drafted match", () => {
    const drafts = { m2: { team1: "1", team2: "" } };
    const s = state({ drafts });
    expect(liveSessionReducer(s, { type: "serverRoundsArrived", previous: s.rounds, rounds: s.rounds, savingMatchIds: new Set() }).drafts).toBe(drafts);
  });

  it("restores only the parts of a snapshot it is given", () => {
    const s = state({ drafts: { m2: { team1: "1", team2: "1" } } });
    const rounds = [s.rounds[0]];
    const next = liveSessionReducer(s, { type: "restored", rounds });
    expect(next.rounds).toBe(rounds);
    expect(next.session).toBe(s.session);
    expect(next.drafts).toBe(s.drafts);
    const all = liveSessionReducer(s, { type: "restored", rounds, session: { ...session, version: 1 }, drafts: {} });
    expect([all.session.version, all.drafts]).toEqual([1, {}]);
  });

  it("edits, restores and clears drafts, letting drafts typed here win over restored ones", () => {
    const typed = liveSessionReducer(state(), { type: "draftChanged", match: { id: "m2", team1Score: null, team2Score: null }, team: "team1", value: "7" });
    expect(typed.drafts).toEqual({ m2: { team1: "7", team2: "" } });
    const restored = liveSessionReducer(typed, { type: "draftsRestored", drafts: { m2: { team1: "1", team2: "1" }, m3: { team1: "2", team2: "9" } } });
    expect(restored.drafts).toEqual({ m2: { team1: "7", team2: "" }, m3: { team1: "2", team2: "9" } });
    expect(liveSessionReducer(restored, { type: "draftsCleared" }).drafts).toEqual({});
  });

  it("records scores, dropping their drafts only when asked", () => {
    const drafts = { m2: { team1: "11", team2: "6" } };
    const scores = [{ matchId: "m2", team1Score: 11, team2Score: 6 }];
    const live = liveSessionReducer(state({ drafts }), { type: "scoresRecorded", scores, now: t(30), clearDrafts: true });
    expect(live.rounds[1].matches[0]).toMatchObject({ status: "completed", team1Score: 11, completedAt: t(30), version: 2 });
    expect(live.drafts).toEqual({});
    expect(liveSessionReducer(state({ drafts }), { type: "scoresRecorded", scores, now: t(30), clearDrafts: false }).drafts).toBe(drafts);
  });

  it("cancels a match, dropping its draft only when asked", () => {
    const drafts = { m3: { team1: "2", team2: "" } };
    expect(liveSessionReducer(state({ drafts }), { type: "matchCancelled", matchId: "m3", clearDraft: true }).drafts).toEqual({});
    const kept = liveSessionReducer(state({ drafts }), { type: "matchCancelled", matchId: "m3", clearDraft: false });
    expect(kept.drafts).toBe(drafts);
    expect(kept.rounds[1].matches[1].status).toBe("cancelled");
  });

  it("adds a pickup game, advancing the session only when it creates the first round", () => {
    const pickup = match("p1", "r2", { courtNumber: 3, status: "completed", team1Score: 11, team2Score: 2 });
    const into = liveSessionReducer(state(), { type: "pickupMatchAdded", match: pickup, matchPlayers: [], sessionId, now: t(40) });
    expect(into.session).toBe(session);
    expect(into.rounds[1].matches.map((m) => m.id)).toEqual(["m2", "m3", "p1"]);

    const fresh = liveSessionReducer(state({ rounds: [], session: { ...session, currentRoundNumber: 0 } }), {
      type: "pickupMatchAdded", match: { ...pickup, roundId: "rx" }, matchPlayers: [], sessionId, now: t(40),
    });
    expect(fresh.rounds).toHaveLength(1);
    expect([fresh.session.currentRoundNumber, fresh.session.version]).toEqual([1, 6]);
  });

  it("starts a round: the proposal gives way and the session moves to it", () => {
    const next = liveSessionReducer(state({ proposal }), { type: "roundStarted", roundNumber: 3 });
    expect(next.proposal).toBeNull();
    expect([next.session.currentRoundNumber, next.session.version]).toEqual([3, 6]);
  });

  it("completes the latest round, keeping the current proposal unless given one", () => {
    const base = state({ proposal });
    const kept = liveSessionReducer(base, { type: "roundCompleted", roundId: "r2", completedAt: t(20), proposal: null });
    expect(kept.proposal).toBe(proposal);
    expect(kept.rounds[1].round).toMatchObject({ status: "completed", completedAt: t(20), version: 2 });
    const other = { ...proposal, seed: 10 };
    expect(liveSessionReducer(base, { type: "roundCompleted", roundId: "r2", completedAt: t(20), proposal: other }).proposal).toBe(other);
  });

  it("advances for review: scores saved without a completion time, round completed at its start, drafts cleared", () => {
    const s = state({ drafts: { m2: { team1: "11", team2: "4" } } });
    const latest = s.rounds[1];
    const next = liveSessionReducer(s, { type: "advancedForReview", latest, scores: [{ matchId: "m2", team1Score: 11, team2Score: 4 }], proposal });
    expect(next.rounds[1].round).toMatchObject({ status: "completed", completedAt: latest.round.startedAt });
    expect(next.rounds[1].matches[0]).toMatchObject({ status: "completed", team1Score: 11, completedAt: null });
    expect(next.proposal).toBe(proposal);
    expect(next.drafts).toEqual({});
    expect(next.session).toBe(s.session);
  });

  it("advances optimistically to the proposed round, then swaps in the server's rounds", () => {
    const s = state({ drafts: { m2: { team1: "11", team2: "4" } } });
    const latest = s.rounds[1];
    const scores = [{ matchId: "m2", team1Score: 11, team2Score: 4 }];
    const optimistic = liveSessionReducer(s, { type: "advancedOptimistically", latest, scores, proposal, sessionId });
    expect(optimistic.rounds.map((r) => r.round.id)).toEqual(["r1", "r2", "temp_round_ses_1_3_9"]);
    expect([optimistic.session.currentRoundNumber, optimistic.session.version, optimistic.drafts]).toEqual([3, 6, {}]);

    const started = round(3, [match("m9", "r3")], "started");
    const onServer = liveSessionReducer(optimistic, {
      type: "advancedOnServer", latest, completedRound: { ...latest.round, status: "completed", version: 4 }, startedRound: started, scores,
    });
    expect(onServer.rounds.map((r) => r.round.id)).toEqual(["r1", "r2", "r3"]);
    expect([onServer.session.currentRoundNumber, onServer.session.version]).toEqual([3, 7]);
  });

  it("removes the latest round: back one round, attendance clamped, proposal replaced, drafts as asked", () => {
    const s = state({ drafts: { m2: { team1: "1", team2: "2" } }, attendance: [{ sessionId, playerId: "late", joinedRound: 3, leftRound: null }] });
    const next = liveSessionReducer(s, { type: "roundRemoved", roundId: "r2", proposal, nextRound: 2, clearDrafts: false });
    expect(next.rounds.map((r) => r.round.id)).toEqual(["r1"]);
    expect([next.session.currentRoundNumber, next.session.version]).toEqual([1, 6]);
    expect(next.attendance[0].joinedRound).toBe(2);
    expect(next.proposal).toBe(proposal);
    expect(next.drafts).toBe(s.drafts);
    expect(liveSessionReducer(s, { type: "roundRemoved", roundId: "r2", proposal: null, nextRound: 2, clearDrafts: true }).drafts).toEqual({});
    expect(liveSessionReducer(state({ session: { ...session, currentRoundNumber: 0 } }), { type: "roundRemoved", roundId: "r2", proposal: null, nextRound: 1, clearDrafts: false }).session.currentRoundNumber).toBe(0);
  });

  it("changes courts and ends the session", () => {
    const courts = liveSessionReducer(state(), { type: "courtsChanged", courtCount: 3, courtPlayerCounts: [4, 4, 2] });
    expect([courts.session.courtCount, courts.session.courtPlayerCounts, courts.session.version]).toEqual([3, [4, 4, 2], 5]);
    const ended = liveSessionReducer(state({ drafts: { m2: { team1: "1", team2: "" } } }), { type: "sessionEnded", endedAt: t(59) });
    expect([ended.session.status, ended.session.endedAt, ended.drafts]).toEqual(["completed", t(59), {}]);
  });

  it("records attendance from the session the organizer acted on, touching sits only during a round", () => {
    const base = { type: "attendanceChanged" as const, playerId: "z", wasPresent: false, existingRecord: undefined, sessionId, currentRoundNumber: 2 };
    const during = liveSessionReducer(state(), { ...base, inProgressRoundId: "r2" });
    expect(during.rounds[1].sits).toEqual([{ roundId: "r2", playerId: "z" }]);
    expect(during.attendance.at(-1)).toEqual({ sessionId, playerId: "z", joinedRound: 3, leftRound: null });
    const before = state();
    const between = liveSessionReducer(before, { ...base, inProgressRoundId: null });
    expect(between.rounds).toBe(before.rounds);
    expect(between.rounds[1].sits).toEqual([]);
  });

  it("updates the viewer's own departure and adds a guest who sits out the round in progress", () => {
    const own = liveSessionReducer(state(), { type: "ownAttendanceChanged", playerId: "b", leftRound: 3 });
    expect(own.attendance.map((a) => a.leftRound)).toEqual([null, 3]);
    expect(liveSessionReducer(state(), { type: "ownAttendanceChanged", playerId: null, leftRound: 3 }).attendance).toEqual(attendance);

    const guest = liveSessionReducer(state(), { type: "guestJoined", playerId: "g", inProgressRoundId: "r2", sessionId, currentRoundNumber: 2 });
    expect(guest.rounds[1].sits).toEqual([{ roundId: "r2", playerId: "g" }]);
    expect(guest.attendance.at(-1)).toEqual({ sessionId, playerId: "g", joinedRound: 3, leftRound: null });
    const between = liveSessionReducer(state(), { type: "guestJoined", playerId: "g", inProgressRoundId: null, sessionId, currentRoundNumber: 2 });
    expect(between.rounds[1].sits).toEqual([]);
  });
});
