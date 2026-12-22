import { describe, expect, it } from "vitest";

import {
  NOT_CHECKED_IN_ERROR,
  OPEN_PLAY_BACKDATE_THRESHOLD_MS,
  OPEN_PLAY_INACTIVITY_TIMEOUT_MS,
  OpenPlaySession,
  type OpenPlayGameRecord,
} from "@/lib/domain/open-play";
import type { AttendanceRecord, MatchRecord } from "@/lib/domain/types";

/** The open play aggregate on its own (#230): its rules, with no storage and no rounds. */

const START = new Date("2026-12-20T18:00:00Z");
const MINUTE = 60_000;
const at = (minutes: number) => new Date(START.getTime() + minutes * MINUTE);

const present = (playerId: string, joinedAt = START): AttendanceRecord => ({
  sessionId: "s1", playerId, joinedRound: 1, leftRound: null, joinedAt, leftAt: null,
});
const left = (playerId: string): AttendanceRecord => ({
  sessionId: "s1", playerId, joinedRound: 1, leftRound: 1, joinedAt: START, leftAt: at(30),
});

function game(id: string, completedAt: Date | null, team1: string[], team2: string[], extra: Partial<MatchRecord> = {}): OpenPlayGameRecord {
  return {
    match: {
      id, roundId: "storage-detail", courtNumber: 1, status: "completed", team1Score: 11, team2Score: 7,
      completedAt, version: 3, rated: team1.length === 2 && team2.length === 2, ...extra,
    },
    team1PlayerIds: team1,
    team2PlayerIds: team2,
  };
}

function openPlay(options: {
  status?: "active" | "completed";
  startedAt?: Date;
  endedAt?: Date | null;
  attendance?: AttendanceRecord[];
  games?: OpenPlayGameRecord[];
  recordedAt?: Date | null;
} = {}): OpenPlaySession {
  return OpenPlaySession.fromState({
    session: {
      id: "s1", groupId: "g1", courtCount: 1, courtPlayerCounts: [4], status: options.status ?? "active",
      currentRoundNumber: 1, startedAt: options.startedAt ?? START, endedAt: options.endedAt ?? null, version: 4,
      type: "open_play",
    },
    attendance: options.attendance ?? ["a", "b", "c", "d"].map((id) => present(id)),
    games: options.games ?? [],
    recordedAt: options.recordedAt === undefined ? START : options.recordedAt,
  });
}

const roster = new Set(["a", "b", "c", "d", "e"]);
const lineup = { team1PlayerIds: ["a", "b"], team2PlayerIds: ["c", "d"], team1Score: 11, team2Score: 9 };

describe("starting open play", () => {
  it("is an active open play session with the caller checked in and nothing played", () => {
    const started = OpenPlaySession.start({
      id: "s1", groupId: "g1", name: "  Friday night  ", startedAt: START, recordedAt: at(5), checkedIn: [present("a")],
    });
    expect(started.session).toMatchObject({
      id: "s1", groupId: "g1", name: "Friday night", status: "active", type: "open_play",
      startedAt: START, endedAt: null, version: 1,
    });
    expect(started.attendance).toEqual([present("a")]);
    expect(started.games).toEqual([]);
    expect(started.recordedAt).toEqual(at(5));
  });

  it("leaves a blank name unset", () => {
    const started = OpenPlaySession.start({ id: "s1", groupId: "g1", name: "   ", startedAt: START, recordedAt: START, checkedIn: [] });
    expect(started.session.name).toBeNull();
  });
});

describe("checking in and out", () => {
  it("keeps the time a returning player first joined", () => {
    const session = openPlay({ attendance: [{ ...left("a"), joinedAt: at(10) }] });
    expect(session.checkIn("a", at(60))).toMatchObject({ playerId: "a", leftRound: null, joinedAt: at(10), leftAt: null });
  });

  it("checks a new player in now, or at the start for a backdated session", () => {
    expect(openPlay().checkIn("e", at(60)).joinedAt).toEqual(at(60));
    const backdatedNow = new Date(START.getTime() + OPEN_PLAY_BACKDATE_THRESHOLD_MS + MINUTE);
    expect(openPlay().checkIn("e", backdatedNow).joinedAt).toEqual(START);
  });

  it("checks a player out now, keeping when they joined", () => {
    expect(openPlay({ attendance: [present("a", at(5))] }).checkOut("a", at(90))).toMatchObject({
      playerId: "a", leftRound: 1, joinedAt: at(5), leftAt: at(90),
    });
  });

  it("counts only checked-in players who are still active in the group as present", () => {
    const session = openPlay({ attendance: [present("a"), left("b"), present("gone")] });
    expect([...session.presentPlayerIds(roster)]).toEqual(["a"]);
    expect(session.isCheckedIn("a")).toBe(true);
    expect(session.isCheckedIn("b")).toBe(false);
  });
});

describe("recording a game", () => {
  it("refuses a player who isn't checked in", () => {
    const decision = openPlay({ attendance: ["a", "b", "c"].map((id) => present(id)) }).recordGame({ ...lineup, id: "m1" }, roster, at(20));
    expect(decision).toEqual({ ok: false, error: NOT_CHECKED_IN_ERROR });
  });

  it("times a live game now, on the next court, and rates only 2 v 2", () => {
    const session = openPlay({ games: [game("m0", at(10), ["a", "b"], ["c", "d"], { courtNumber: 3 })] });
    const doubles = session.recordGame({ ...lineup, id: "m1" }, roster, at(20));
    expect(doubles).toMatchObject({ ok: true, value: { game: { id: "m1", courtNumber: 4, completedAt: at(20), rated: true } } });
    const singles = session.recordGame({ ...lineup, id: "m2", team1PlayerIds: ["a"], team2PlayerIds: ["c"], courtNumber: 1 }, roster, at(20));
    expect(singles).toMatchObject({ ok: true, value: { game: { courtNumber: 1, rated: false } } });
  });

  it("times a game in an ended session a minute after its latest game", () => {
    const session = openPlay({ status: "completed", endedAt: at(120), games: [game("m0", at(40), ["a", "b"], ["c", "d"])] });
    const decision = session.recordGame({ ...lineup, id: "m1" }, roster, at(600));
    expect(decision).toMatchObject({ ok: true, value: { game: { completedAt: at(41) } } });
  });

  it("times the first game of a backdated session a minute after its start", () => {
    const backdatedNow = new Date(START.getTime() + OPEN_PLAY_BACKDATE_THRESHOLD_MS + MINUTE);
    const decision = openPlay({ recordedAt: null }).recordGame({ ...lineup, id: "m1" }, roster, backdatedNow);
    expect(decision).toMatchObject({ ok: true, value: { game: { completedAt: at(1) }, recordedAt: START } });
  });

  it("sets the session up on the clock with its first game when nothing was recorded", () => {
    const decision = openPlay({ recordedAt: null }).recordGame({ ...lineup, id: "m1" }, roster, at(20));
    expect(decision).toMatchObject({ ok: true, value: { recordedAt: at(20) } });
    const recorded = openPlay({ recordedAt: at(2) }).recordGame({ ...lineup, id: "m1" }, roster, at(20));
    expect(recorded).toMatchObject({ ok: true, value: { recordedAt: at(2) } });
  });
});

describe("revising a game", () => {
  it("lets a player who checked out stay in the game, but not join one", () => {
    const session = openPlay({
      attendance: [left("a"), present("b"), present("c"), present("d")],
      games: [game("m1", at(10), ["a", "b"], ["c", "d"])],
    });
    expect(session.reviseGame("m1", { ...lineup, team1Score: 4 }, roster, at(30))).toMatchObject({
      ok: true, value: { match: { id: "m1", team1Score: 4, completedAt: at(10), version: 3 } },
    });
    const withNewcomer = { ...lineup, team1PlayerIds: ["e", "b"] };
    expect(session.reviseGame("m1", withNewcomer, roster, at(30))).toEqual({ ok: false, error: NOT_CHECKED_IN_ERROR });
  });

  it("refuses a game that isn't in the session", () => {
    expect(openPlay().reviseGame("elsewhere", lineup, roster, at(30))).toEqual({ ok: false, error: "Match not found." });
  });
});

describe("ending", () => {
  it("ends a live session now", () => {
    expect(openPlay().endedAt(at(90))).toEqual(at(90));
  });

  it("ends a backdated session at its last game, at least a minute after its start", () => {
    const backdatedNow = new Date(START.getTime() + OPEN_PLAY_BACKDATE_THRESHOLD_MS + MINUTE);
    expect(openPlay({ games: [game("m1", at(75), ["a", "b"], ["c", "d"])] }).endedAt(backdatedNow)).toEqual(at(75));
    expect(openPlay().endedAt(backdatedNow)).toEqual(at(1));
  });

  it("closes after the inactivity window since the last game, at that game", () => {
    const session = openPlay({ games: [game("m1", at(30), ["a", "b"], ["c", "d"]), game("m2", at(200), ["a", "b"], ["c", "d"], { status: "cancelled" })] });
    const window = OPEN_PLAY_INACTIVITY_TIMEOUT_MS / MINUTE;
    expect(session.shouldAutoClose(at(30 + window - 1))).toBe(false);
    expect(session.shouldAutoClose(at(30 + window))).toBe(true);
    expect(session.autoCloseEndedAt(at(30 + window))).toEqual(at(30));
  });

  it("counts the last setup on the clock as activity", () => {
    const window = OPEN_PLAY_INACTIVITY_TIMEOUT_MS / MINUTE;
    expect(openPlay({ recordedAt: at(100) }).shouldAutoClose(at(window + 50))).toBe(false);
  });

  it("never auto-closes an ended session", () => {
    expect(openPlay({ status: "completed", endedAt: at(60) }).shouldAutoClose(at(10_000))).toBe(false);
  });
});

describe("moving to a new date", () => {
  it("shifts the end and every game with the start", () => {
    const ended = openPlay({
      status: "completed", endedAt: at(120), recordedAt: at(1),
      games: [game("m1", at(30), ["a", "b"], ["c", "d"]), game("m2", null, ["a", "b"], ["c", "d"])],
    });
    const moved = ended.movedTo(at(-24 * 60), at(5_000));
    expect(moved.session.startedAt).toEqual(at(-24 * 60));
    expect(moved.session.endedAt).toEqual(at(120 - 24 * 60));
    expect(moved.games.map((g) => g.match.completedAt)).toEqual([at(30 - 24 * 60), null]);
    expect(moved.games.map((g) => g.match.version)).toEqual([3, 3]);
    expect(moved.recordedAt).toEqual(at(1 - 24 * 60));
  });

  it("counts moving a live session as activity", () => {
    expect(openPlay().movedTo(at(-60), at(10)).recordedAt).toEqual(at(10));
  });
});
