import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import {
  OpenPlayManagerClient,
  type OpenPlayManagerClientProps,
} from "@/app/g/[groupId]/sessions/[sessionId]/open-play-manager-client";
import type { AttendanceRecord, MatchPlayerRecord, MatchRecord, PlayerRecord, SessionRecord, StartedRoundRecord } from "@/lib/domain/types";

/**
 * The open play manager's rendered markup in each major state, pinned before the component is
 * broken up (#233). Splitting it into hooks and presentational components must leave every one
 * of these byte-identical: same elements, classes, text and attributes.
 */

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
}));

const store: Record<string, string> = {};
const storage: Storage = {
  getItem: (key) => store[key] ?? null,
  setItem: (key, value) => { store[key] = value; },
  removeItem: (key) => { delete store[key]; },
  clear: () => { for (const key of Object.keys(store)) delete store[key]; },
  key: (index) => Object.keys(store)[index] ?? null,
  get length() { return Object.keys(store).length; },
};

const groupId = "grp_100";
const sessionId = "ses_op_1";
const at = (minute: number) => new Date(Date.UTC(2026, 9, 10, 14, minute));
const breakdown = { playingTime: 0, consecutiveSit: 0, partnerRepeat: 0, skillBalance: 0, opponentRepeat: 0, tieBreak: 0, total: 0 };

const names = ["Alice", "Bob", "Charlie", "Dave", "Erin", "Frank", "Grace"];
const players: PlayerRecord[] = names.map((name, index) => ({
  id: `p${index + 1}`, groupId, name, active: true, initialRating: 1200, rating: 1180 + index * 7, ratedGamesPlayed: index === 4 ? 0 : 3,
  gender: index % 2 === 0 ? "female" : "male",
  accountId: index === 0 ? "acc_alice" : index === 1 ? "acc_bob" : null,
  username: index === 0 ? "alice" : null,
  isPublic: index === 1 ? false : undefined,
  pinned: index === 2,
}));
// Grace (p7) is on the roster but not checked in; Frank (p6) left.
const attendance: AttendanceRecord[] = players.slice(0, 6).map((player, index) => ({
  sessionId, playerId: player.id, joinedRound: 1, leftRound: index === 5 ? 1 : null,
  joinedAt: index === 0 ? at(10) : undefined, leftAt: index === 5 ? at(50) : undefined,
}));

const activeSession: SessionRecord = {
  id: sessionId, groupId, name: "Saturday Drop-in", type: "open_play", courtCount: 2, status: "active",
  startedAt: at(0), endedAt: null, currentRoundNumber: 1, version: 4,
};
const completedSession: SessionRecord = { ...activeSession, status: "completed", endedAt: at(95) };

const mp = (matchId: string, playerId: string, team: 1 | 2, rated = true): MatchPlayerRecord => ({
  matchId, playerId, team, ratingBefore: rated ? 1200 : null, ratingAfter: rated ? (team === 1 ? 1207 : 1193) : null,
});
const match = (id: string, minute: number, t1: number, t2: number, status: MatchRecord["status"] = "completed"): MatchRecord => ({
  id, roundId: "rnd_1", courtNumber: 1, team1Score: t1, team2Score: t2, status, completedAt: status === "completed" ? at(minute) : null, version: 1,
});
const games: StartedRoundRecord[] = [{
  round: { id: "rnd_1", sessionId, roundNumber: 1, status: "started", seed: 1, scoreBreakdown: breakdown, createdAt: at(0), startedAt: at(0), completedAt: null, version: 1 },
  matches: [
    match("m_1", 20, 11, 7),
    // The same four players and score as m_1, flagged as a possible duplicate.
    match("m_2", 24, 7, 11),
    match("m_3", 40, 11, 9),
    match("m_4", 55, 6, 11),
  ],
  matchPlayers: [
    mp("m_1", "p1", 1), mp("m_1", "p2", 1), mp("m_1", "p3", 2), mp("m_1", "p4", 2),
    mp("m_2", "p3", 1), mp("m_2", "p4", 1), mp("m_2", "p1", 2), mp("m_2", "p2", 2),
    // Singles.
    mp("m_3", "p5", 1, false), mp("m_3", "p6", 2, false),
    // 2v1.
    mp("m_4", "p2", 1), mp("m_4", "p3", 1), mp("m_4", "p4", 2),
  ],
  sits: [],
}];

function render(overrides: Partial<OpenPlayManagerClientProps> = {}) {
  return renderToStaticMarkup(
    <OpenPlayManagerClient
      groupId={groupId}
      groupName="Test Group"
      session={activeSession}
      players={players}
      attendance={attendance}
      startedRounds={games}
      isOrganizer
      isHost
      isMember
      currentViewerPlayerId="p1"
      {...overrides}
    />,
  );
}

const originalTimeZone = process.env.TZ;

describe("OpenPlayManagerClient markup (#233)", () => {
  beforeAll(() => {
    // Pin the zone the times render in, so the snapshots match on any machine.
    process.env.TZ = "UTC";
  });
  afterAll(() => {
    process.env.TZ = originalTimeZone;
  });

  beforeEach(() => {
    storage.clear();
    class MockResizeObserver { observe() {} unobserve() {} disconnect() {} }
    Object.defineProperty(globalThis, "ResizeObserver", { value: MockResizeObserver, writable: true, configurable: true });
    Object.defineProperty(globalThis, "window", {
      value: { addEventListener: () => {}, removeEventListener: () => {}, dispatchEvent: () => true, localStorage: storage, ResizeObserver: MockResizeObserver },
      writable: true, configurable: true,
    });
    Object.defineProperty(globalThis, "localStorage", { value: storage, writable: true, configurable: true });
  });

  const states: Record<string, Partial<OpenPlayManagerClientProps>> = {
    "active, organizer checked in, with games and a duplicate": {},
    "active, organizer, no games yet": { startedRounds: [] },
    "active, organizer not checked in": { currentViewerPlayerId: "p7" },
    "active, member checked in": { isOrganizer: false, isHost: false, currentViewerPlayerId: "p2" },
    "active, member not checked in": { isOrganizer: false, isHost: false, currentViewerPlayerId: "p7" },
    "active, visitor who is not a member": { isOrganizer: false, isHost: false, isMember: false, currentViewerPlayerId: null },
    "active, too few players for doubles": { attendance: attendance.slice(0, 3) },
    "active, singles": { initialMatchType: "singles" },
    "active, 2v1": { initialMatchType: "2v1" },
    "active, from a profile": { isFromProfile: true },
    "active, no group name": { groupName: undefined },
    "completed, organizer who can revise": { session: completedSession, canReviseCompletedSession: true },
    "completed, member allowed to revise": { session: completedSession, isOrganizer: false, isHost: false, currentViewerPlayerId: "p2", canReviseCompletedSession: true },
    "completed, member who played": { session: completedSession, isOrganizer: false, isHost: false, currentViewerPlayerId: "p2" },
    "completed, member who did not play": { session: completedSession, isOrganizer: false, isHost: false, currentViewerPlayerId: "p7" },
    "completed, signed out": { session: completedSession, isOrganizer: false, isHost: false, isMember: false, currentViewerPlayerId: null },
    "completed, no games": { session: completedSession, startedRounds: [], canReviseCompletedSession: true },
    "completed, unnamed": { session: { ...completedSession, name: null } },
  };

  for (const [name, overrides] of Object.entries(states)) {
    it(name, () => {
      expect(render(overrides)).toMatchSnapshot();
    });
  }
});
