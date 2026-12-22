import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { SessionManagerClient, type SessionManagerClientProps, type SessionSettingsTab } from "@/app/g/[groupId]/sessions/[sessionId]/session-manager-client";
import type { AttendanceRecord, PlayerRecord, RoundProposal, SessionRecord, StartedRoundRecord } from "@/lib/domain/types";

/**
 * The session manager's rendered markup in each major state, pinned before the component is
 * broken up (#233). Splitting it into hooks and presentational components must leave every
 * one of these byte-identical: same elements, classes, text and attributes.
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
const sessionId = "ses_200";
const at = (minute: number) => new Date(Date.UTC(2026, 9, 10, 14, minute));
const breakdown = { playingTime: 0, consecutiveSit: 0, partnerRepeat: 0, skillBalance: 0, opponentRepeat: 0, tieBreak: 0, total: 0 };

const names = ["Alice", "Bob", "Charlie", "Dave", "Erin", "Frank", "Grace", "Heidi", "Ivan"];
const players: PlayerRecord[] = names.map((name, index) => ({
  id: `p${index + 1}`, groupId, name, active: true, initialRating: 1200, rating: 1180 + index * 5, ratedGamesPlayed: 2,
  gender: index % 2 === 0 ? "female" : "male", accountId: index === 0 ? "acc_alice" : null, username: index === 0 ? "alice" : null,
  pinned: index === 1,
}));
const attendance: AttendanceRecord[] = players.map((player, index) => ({
  sessionId, playerId: player.id, joinedRound: 1, leftRound: index === 8 ? 2 : null,
}));

const activeSession: SessionRecord = {
  id: sessionId, groupId, courtCount: 2, status: "active", startedAt: at(0), endedAt: null, currentRoundNumber: 1, version: 3,
  name: "Tuesday Ladder",
};
const completedRound: StartedRoundRecord = {
  round: { id: "rnd_1", sessionId, roundNumber: 1, status: "completed", seed: 11, scoreBreakdown: breakdown, createdAt: at(5), startedAt: at(5), completedAt: at(25), version: 2 },
  matches: [
    { id: "m_1", roundId: "rnd_1", courtNumber: 1, team1Score: 11, team2Score: 7, status: "completed", completedAt: at(20), version: 2 },
    { id: "m_2", roundId: "rnd_1", courtNumber: 2, team1Score: 9, team2Score: 11, status: "completed", completedAt: at(24), version: 2 },
  ],
  matchPlayers: [
    ...["p1", "p2"].map((playerId) => ({ matchId: "m_1", playerId, team: 1 as const, ratingBefore: 1200, ratingAfter: 1208 })),
    ...["p3", "p4"].map((playerId) => ({ matchId: "m_1", playerId, team: 2 as const, ratingBefore: 1200, ratingAfter: 1192 })),
    ...["p5", "p6"].map((playerId) => ({ matchId: "m_2", playerId, team: 1 as const, ratingBefore: 1200, ratingAfter: 1194 })),
    ...["p7", "p8"].map((playerId) => ({ matchId: "m_2", playerId, team: 2 as const, ratingBefore: 1200, ratingAfter: 1206 })),
  ],
  sits: [{ roundId: "rnd_1", playerId: "p9" }],
};
const inProgressRound: StartedRoundRecord = {
  round: { id: "rnd_2", sessionId, roundNumber: 2, status: "started", seed: 22, scoreBreakdown: breakdown, createdAt: at(30), startedAt: at(30), completedAt: null, version: 1 },
  matches: [
    { id: "m_3", roundId: "rnd_2", courtNumber: 1, team1Score: null, team2Score: null, status: "pending", completedAt: null, version: 1 },
    { id: "m_4", roundId: "rnd_2", courtNumber: 2, team1Score: 11, team2Score: 4, status: "completed", completedAt: at(40), version: 2 },
  ],
  matchPlayers: [
    ...["p1", "p3"].map((playerId) => ({ matchId: "m_3", playerId, team: 1 as const, ratingBefore: null, ratingAfter: null })),
    ...["p5", "p7"].map((playerId) => ({ matchId: "m_3", playerId, team: 2 as const, ratingBefore: null, ratingAfter: null })),
    ...["p2", "p4"].map((playerId) => ({ matchId: "m_4", playerId, team: 1 as const, ratingBefore: 1208, ratingAfter: 1214 })),
    ...["p6", "p8"].map((playerId) => ({ matchId: "m_4", playerId, team: 2 as const, ratingBefore: 1194, ratingAfter: 1188 })),
  ],
  sits: [{ roundId: "rnd_2", playerId: "p9" }],
};
const proposal: RoundProposal = {
  seed: 42, score: 0, scoreBreakdown: breakdown,
  courts: [
    { courtNumber: 1, team1: ["p1", "p4"], team2: ["p2", "p5"] },
    { courtNumber: 2, team1: ["p3", "p6"], team2: ["p7", "p8"] },
  ],
  sitting: ["p9"],
};

const base: SessionManagerClientProps = {
  groupId, groupName: "Downtown Club", session: activeSession, players, attendance, startedRounds: [completedRound],
  initialProposal: proposal, canManage: true, isOrganizer: true, isHost: true, currentViewerPlayerId: "p1",
  partnerRequests: [],
};

function render(overrides: Partial<SessionManagerClientProps> = {}) {
  return renderToStaticMarkup(<SessionManagerClient {...base} {...overrides} />);
}

describe("SessionManagerClient markup (#233)", () => {
  // Times render in the machine's zone; pin it so the snapshots match on every machine and in CI.
  const originalTimeZone = process.env.TZ;
  beforeAll(() => { process.env.TZ = "UTC"; });
  afterAll(() => {
    if (originalTimeZone === undefined) delete process.env.TZ;
    else process.env.TZ = originalTimeZone;
  });

  beforeEach(() => {
    storage.clear();
    Object.defineProperty(globalThis, "window", {
      value: { addEventListener: () => {}, removeEventListener: () => {}, dispatchEvent: () => true, localStorage: storage },
      writable: true, configurable: true,
    });
    Object.defineProperty(globalThis, "localStorage", { value: storage, writable: true, configurable: true });
  });

  it("proposed round, organizer", () => {
    expect(render()).toMatchSnapshot();
  });

  it("proposed round, member", () => {
    expect(render({ canManage: false, isOrganizer: false, isHost: false, currentViewerPlayerId: "p2" })).toMatchSnapshot();
  });

  it("round in progress, organizer", () => {
    expect(render({
      session: { ...activeSession, currentRoundNumber: 2 }, startedRounds: [completedRound, inProgressRound], initialProposal: null,
    })).toMatchSnapshot();
  });

  it("round in progress, member", () => {
    expect(render({
      session: { ...activeSession, currentRoundNumber: 2 }, startedRounds: [completedRound, inProgressRound], initialProposal: null,
      canManage: false, isOrganizer: false, isHost: false, currentViewerPlayerId: "p3",
    })).toMatchSnapshot();
  });

  it("completed session", () => {
    expect(render({
      session: { ...activeSession, status: "completed", endedAt: at(59), currentRoundNumber: 2 },
      startedRounds: [completedRound, { ...inProgressRound, round: { ...inProgressRound.round, status: "completed", completedAt: at(45) } }],
      initialProposal: null, canReviseCompletedSession: true,
    })).toMatchSnapshot();
  });

  it("over capacity", () => {
    expect(render({
      session: { ...activeSession, courtCount: 1 }, initialProposal: null,
      initialProposalError: "Not enough courts for everyone present.",
    })).toMatchSnapshot();
  });

  it("proposal error", () => {
    expect(render({ initialProposal: null, initialProposalError: "Could not build a lineup." })).toMatchSnapshot();
  });

  const tabs: SessionSettingsTab[] = ["attendance", "court_config", "partners", "stay_together", "preferences"];
  for (const tab of tabs) {
    it(`settings modal, ${tab} tab`, () => {
      expect(render({
        initialOpenSettingsModal: true, initialSettingsModalTab: tab, initialAddGuestOpen: tab === "attendance",
        session: { ...activeSession, stayTogetherPairs: [["p1", "p2"]] },
      })).toMatchSnapshot();
    });
  }
});
