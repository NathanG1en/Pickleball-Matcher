import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { SessionManagerClient, type SessionManagerClientProps, type SessionSettingsTab } from "@/app/g/[groupId]/sessions/[sessionId]/session-manager-client";
import { DEFAULT_UI_PREFERENCES } from "@/lib/preferences/ui-preferences";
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

/** Four finished rounds, so Rounds shows "Show All": a cancelled match, a pickup court, a 1v1 and a former player. */
function manyRounds(): StartedRoundRecord[] {
  const round = (n: number, status: "completed" | "started" = "completed"): StartedRoundRecord["round"] => ({
    id: `rnd_m${n}`, sessionId, roundNumber: n, status, seed: n, scoreBreakdown: breakdown,
    createdAt: at(n * 10), startedAt: at(n * 10), completedAt: status === "completed" ? at(n * 10 + 8) : null, version: 2,
  });
  const team = (matchId: string, ids: string[], team: 1 | 2, before = 1200, after = 1204) =>
    ids.map((playerId) => ({ matchId, playerId, team, ratingBefore: before, ratingAfter: after }));
  return [
    {
      round: round(1),
      matches: [
        { id: "mm_1a", roundId: "rnd_m1", courtNumber: 1, team1Score: 11, team2Score: 9, status: "completed", completedAt: at(17), version: 2 },
        { id: "mm_1b", roundId: "rnd_m1", courtNumber: 2, team1Score: null, team2Score: null, status: "cancelled", completedAt: null, version: 3 },
      ],
      matchPlayers: [...team("mm_1a", ["p1", "p2"], 1), ...team("mm_1a", ["p3", "p4"], 2, 1200, 1196), ...team("mm_1b", ["p5", "p6"], 1), ...team("mm_1b", ["p7", "p8"], 2)],
      sits: [{ roundId: "rnd_m1", playerId: "p9" }],
    },
    {
      round: round(2),
      matches: [
        { id: "mm_2a", roundId: "rnd_m2", courtNumber: 1, team1Score: 6, team2Score: 11, status: "completed", completedAt: at(26), version: 2 },
        { id: "mm_2b", roundId: "rnd_m2", courtNumber: 3, team1Score: 11, team2Score: 2, status: "completed", completedAt: null, version: 2 },
      ],
      matchPlayers: [...team("mm_2a", ["p1", "p5"], 1, 1204, 1199), ...team("mm_2a", ["p2", "p6"], 2), ...team("mm_2b", ["p3"], 1), ...team("mm_2b", ["p7"], 2), ...team("mm_2b", ["p_gone"], 2)],
      sits: [],
    },
    {
      round: round(3),
      matches: [{ id: "mm_3a", roundId: "rnd_m3", courtNumber: 1, team1Score: 11, team2Score: 11, status: "completed", completedAt: at(95), version: 2 }],
      matchPlayers: [...team("mm_3a", ["p4", "p8"], 1), ...team("mm_3a", ["p9", "p6"], 2)],
      sits: [{ roundId: "rnd_m3", playerId: "p1" }, { roundId: "rnd_m3", playerId: "p_gone" }],
    },
    {
      round: round(4),
      matches: [{ id: "mm_4a", roundId: "rnd_m4", courtNumber: 2, team1Score: 4, team2Score: 11, status: "completed", completedAt: at(48), version: 2 }],
      matchPlayers: [...team("mm_4a", ["p1", "p3"], 1), ...team("mm_4a", ["p2", "p4"], 2)],
      sits: [],
    },
  ];
}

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
    class MockResizeObserver {
      observe() {}
      unobserve() {}
      disconnect() {}
    }
    Object.defineProperty(globalThis, "ResizeObserver", {
      value: MockResizeObserver,
      writable: true,
      configurable: true,
    });
    Object.defineProperty(globalThis, "window", {
      value: {
        addEventListener: () => {},
        removeEventListener: () => {},
        dispatchEvent: () => true,
        localStorage: storage,
        ResizeObserver: MockResizeObserver,
      },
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

  it("completed session with four rounds, cancelled and pickup matches", () => {
    expect(render({
      session: { ...activeSession, status: "completed", endedAt: at(130), currentRoundNumber: 4 },
      players: [...players, { ...players[0], id: "p_gone", name: "Gone Guest", active: false }],
      startedRounds: manyRounds(), initialProposal: null, canReviseCompletedSession: true,
    })).toMatchSnapshot();
  });

  it("completed session, member who can revise, not a player", () => {
    expect(render({
      session: { ...activeSession, status: "completed", endedAt: at(130), currentRoundNumber: 4, name: null },
      startedRounds: manyRounds(), initialProposal: null, canManage: false, isOrganizer: false, isHost: false,
      canReviseCompletedSession: true, currentViewerPlayerId: null, groupName: undefined,
    })).toMatchSnapshot();
  });

  it("completed session with no rounds", () => {
    expect(render({
      session: { ...activeSession, status: "completed", endedAt: at(1), currentRoundNumber: 0 },
      startedRounds: [], initialProposal: null, canManage: false, isOrganizer: false, isHost: false,
    })).toMatchSnapshot();
  });

  it("round in progress with past rounds, cancelled and pickup matches", () => {
    const rounds = manyRounds();
    const live = { ...rounds[3], round: { ...rounds[3].round, status: "started" as const, completedAt: null },
      matches: rounds[3].matches.map((m) => ({ ...m, status: "pending" as const, team1Score: null, team2Score: null, completedAt: null })) };
    expect(render({
      session: { ...activeSession, currentRoundNumber: 4 },
      players: [...players, { ...players[0], id: "p_gone", name: "Gone Guest", active: false }],
      startedRounds: [...rounds.slice(0, 3), live], initialProposal: null,
    })).toMatchSnapshot();
  });

  it("past rounds, member view", () => {
    expect(render({
      session: { ...activeSession, currentRoundNumber: 4 }, startedRounds: manyRounds(), canManage: false, isOrganizer: false,
      isHost: false, currentViewerPlayerId: "p2",
    })).toMatchSnapshot();
  });

  const savedPreferences = { ...DEFAULT_UI_PREFERENCES, confirmMatchups: true, showFirstServer: false, dismissedPrompts: ["manual_edit" as const] };

  // Two courts of four (8 spots) for five present players: more spots than players.
  const fivePresent = attendance.map((a, i) => (i < 5 ? a : { ...a, leftRound: 1 }));
  const overBooked: Partial<SessionManagerClientProps> = {
    session: { ...activeSession, courtCount: 2, courtPlayerCounts: [4, 4], currentRoundNumber: 1 },
    attendance: fivePresent, startedRounds: [completedRound], initialProposal: null,
  };

  it("more court spots than players, organizer", () => {
    expect(render(overBooked)).toMatchSnapshot();
  });

  it("more court spots than players, settings on the Courts tab", () => {
    expect(render({ ...overBooked, initialOpenSettingsModal: true, initialSettingsModalTab: "court_config" })).toMatchSnapshot();
  });

  it("more court spots than players, settings on the Attendance tab", () => {
    expect(render({ ...overBooked, initialOpenSettingsModal: true, initialSettingsModalTab: "attendance" })).toMatchSnapshot();
  });

  it("mixed court sizes, settings on the Courts tab", () => {
    expect(render({
      session: { ...activeSession, courtCount: 3, courtPlayerCounts: [4, 3, 2] }, initialProposal: null,
      initialOpenSettingsModal: true, initialSettingsModalTab: "court_config",
    })).toMatchSnapshot();
  });

  it("organizer with saved account preferences, settings on the Prefs tab", () => {
    expect(render({
      initialOpenSettingsModal: true, initialSettingsModalTab: "preferences",
      initialUiPreferences: savedPreferences,
    })).toMatchSnapshot();
  });

  it("organizer with saved account preferences, proposed round", () => {
    expect(render({
      initialUiPreferences: savedPreferences,
    })).toMatchSnapshot();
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
