import React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { SessionManagerClient } from "@/app/g/[groupId]/sessions/[sessionId]/session-manager-client";
import type { AttendanceRecord, PlayerRecord, RoundProposal, SessionRecord, StartedRoundRecord } from "@/lib/domain/types";

const transitionMock = vi.hoisted(() => vi.fn());
vi.mock("react", async importOriginal => {
  const actual = await importOriginal<typeof import("react")>();
  return { ...actual, useTransition: transitionMock };
});

const mockStorage: Record<string, string> = {};
const storageMock: Storage = {
  getItem: (key: string) => mockStorage[key] || null,
  setItem: (key: string, val: string) => {
    mockStorage[key] = val;
  },
  removeItem: (key: string) => {
    delete mockStorage[key];
  },
  clear: () => {
    for (const key of Object.keys(mockStorage)) {
      delete mockStorage[key];
    }
  },
  key: (index: number) => Object.keys(mockStorage)[index] || null,
  get length() {
    return Object.keys(mockStorage).length;
  },
};

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: vi.fn(),
    replace: vi.fn(),
    refresh: vi.fn(),
  }),
}));

describe("SessionManagerClient Component", () => {
  beforeEach(() => {
    transitionMock.mockReset().mockImplementation(React.useTransition);
    storageMock.clear();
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
        localStorage: storageMock,
        ResizeObserver: MockResizeObserver,
      },
      writable: true,
      configurable: true,
    });
    Object.defineProperty(globalThis, "localStorage", {
      value: storageMock,
      writable: true,
      configurable: true,
    });
  });
  const groupId = "grp_100";
  const sessionId = "ses_200";

  const completedSession: SessionRecord = {
    id: sessionId,
    groupId,
    courtCount: 2,
    status: "completed",
    startedAt: new Date("2026-10-10T14:00:00.000Z"),
    endedAt: new Date("2026-10-10T15:30:00.000Z"),
    currentRoundNumber: 1,
    version: 2,
  };

  const players: PlayerRecord[] = [
    { id: "p1", groupId, name: "Alice", active: true, initialRating: 1200, rating: 1210, ratedGamesPlayed: 1 },
    { id: "p2", groupId, name: "Bob", active: true, initialRating: 1200, rating: 1210, ratedGamesPlayed: 1 },
    { id: "p3", groupId, name: "Charlie", active: true, initialRating: 1200, rating: 1190, ratedGamesPlayed: 1 },
    { id: "p4", groupId, name: "Dave", active: true, initialRating: 1200, rating: 1190, ratedGamesPlayed: 1 },
  ];

  const attendance: AttendanceRecord[] = players.map((p) => ({
    sessionId,
    playerId: p.id,
    joinedRound: 1,
    leftRound: null,
  }));

  const startedRounds: StartedRoundRecord[] = [
    {
      round: {
        id: "rnd_1",
        sessionId,
        roundNumber: 1,
        status: "completed",
        seed: 1234,
        scoreBreakdown: { playingTime: 0, consecutiveSit: 0, partnerRepeat: 0, skillBalance: 0, opponentRepeat: 0, tieBreak: 0, total: 0 },
        createdAt: new Date("2026-10-10T14:05:00.000Z"),
        startedAt: new Date("2026-10-10T14:05:00.000Z"),
        completedAt: new Date("2026-10-10T14:25:00.000Z"),
        version: 1,
      },
      matches: [
        {
          id: "m_1",
          roundId: "rnd_1",
          courtNumber: 1,
          team1Score: 11,
          team2Score: 7,
          status: "completed",
          completedAt: new Date("2026-10-10T14:25:00.000Z"),
          version: 1,
        },
      ],
      matchPlayers: [
        { matchId: "m_1", playerId: "p1", team: 1, ratingBefore: 1200, ratingAfter: 1210 },
        { matchId: "m_1", playerId: "p2", team: 1, ratingBefore: 1200, ratingAfter: 1210 },
        { matchId: "m_1", playerId: "p3", team: 2, ratingBefore: 1200, ratingAfter: 1190 },
        { matchId: "m_1", playerId: "p4", team: 2, ratingBefore: 1200, ratingAfter: 1190 },
      ],
      sits: [],
    },
  ];

  it("renders completed session summary view with stats and match results without redirecting", () => {
    const html = renderToStaticMarkup(
      <SessionManagerClient
        groupId={groupId}
        groupName="Downtown Club"
        session={completedSession}
        players={players}
        attendance={attendance}
        startedRounds={startedRounds}
        initialProposal={null}
        canManage={true}
        isOrganizer={true}
      />
    );

    expect(html).toContain('data-testid="completed-session-full-view"');
    expect(html).toContain("Downtown Club");
    expect(html).toContain("Oct 10, 2026");
    expect(html).not.toContain('data-testid="completed-session-badge"');
    expect(html).toContain("Round");
    expect(html).toContain("Game");
    expect(html).toContain("Courts");
    expect(html).toContain("Players");
    expect(html).toContain("Standings");
    expect(html).toContain("Highlights");
    expect(html).toContain("Nail-Biter");
    expect(html).toContain("Most Wins");
    expect(html).toContain("Most Partners");
    expect(html).toContain("Alice · Bob");
    expect(html).toContain("Rounds");
    expect(html).toContain("Alice &amp; Bob");
    expect(html).toContain("Charlie &amp; Dave");
    expect(html).toContain("11");
    expect(html).toContain("7");
    expect(html).toContain('aria-label="Go back"');
    expect(html).toContain('title="Back to Group"');
    expect(html).not.toContain('0<section data-testid="partner-requests"');
    expect(html).not.toContain('data-viewer-highlight="true"');
  });

  it("renders personal session view in session summary when a player is signed in", () => {
    const html = renderToStaticMarkup(
      <SessionManagerClient
        groupId={groupId}
        groupName="Downtown Club"
        session={completedSession}
        players={players}
        attendance={attendance}
        startedRounds={startedRounds}
        initialProposal={null}
        canManage={true}
        isOrganizer={true}
        currentViewerPlayerId="p1"
      />
    );

    expect(html).toContain('data-testid="completed-session-full-view"');
    expect(html).not.toContain('data-testid="completed-session-badge"');
    expect(html).not.toContain("Session complete");
    expect(html).not.toContain('data-testid="session-signoff"');
    expect(html).not.toContain("Session Settings");
    expect(html).toContain('data-testid="personal-session-summary"');
    expect(html).toContain('data-relly-pose="celebrate"');
    expect(html).not.toContain('data-relly-pose="peek"');
    expect(html).toContain("Your Session");
    expect(html).toContain("win");
    expect(html).toContain("losses");
    expect(html).toContain("game");
    expect(html).toContain("All (1)");
    expect(html).toContain("My Games");
    expect(html).toContain('data-viewer-highlight="true"');
    expect(html).not.toContain("Games Won");
    expect(html).not.toContain("You won 1 game and lost 0 games.");
  });

  it("shows peeking Relly on the stat bar for non-participants and confused Relly when empty", () => {
    const html = renderToStaticMarkup(
      <SessionManagerClient
        groupId={groupId}
        session={completedSession}
        players={players}
        startedRounds={[]}
        initialProposal={null}
      />
    );
    expect(html).not.toContain('data-testid="personal-session-summary"');
    expect(html).toContain('data-relly-pose="peek"');
    expect(html).toContain('data-relly-pose="confused"');
    expect(html).toContain("No rounds played in this session.");
  });

  it.each(["active", "empty"] as const)("does not show recap highlights for an %s session", (scenario) => {
    const html = renderToStaticMarkup(
      <SessionManagerClient
        groupId={groupId}
        session={scenario === "active" ? { ...completedSession, status: "active", endedAt: null } : completedSession}
        players={players}
        startedRounds={scenario === "empty" ? [] : startedRounds}
        initialProposal={null}
      />
    );
    expect(html).not.toContain('data-testid="session-highlights"');
  });

  it("safely handles started rounds with missing matchPlayers or sits without throwing", () => {
    const partialStartedRounds = [
      {
        round: {
          id: "rnd_1",
          sessionId,
          roundNumber: 1,
          status: "completed" as const,
          seed: 1234,
          scoreBreakdown: {},
          createdAt: new Date("2026-10-10T14:05:00.000Z"),
          startedAt: new Date("2026-10-10T14:05:00.000Z"),
          completedAt: new Date("2026-10-10T14:25:00.000Z"),
          version: 1,
        },
        matches: [
          {
            id: "m_1",
            roundId: "rnd_1",
            courtNumber: 1,
            team1Score: 11,
            team2Score: 7,
            status: "completed" as const,
            completedAt: new Date("2026-10-10T14:25:00.000Z"),
            version: 1,
          },
        ],
      },
    ] as unknown as StartedRoundRecord[];

    const html = renderToStaticMarkup(
      <SessionManagerClient
        groupId={groupId}
        session={completedSession}
        players={players}
        attendance={attendance}
        startedRounds={partialStartedRounds}
        initialProposal={null}
      />
    );

    expect(html).toContain('data-testid="completed-session-full-view"');
    expect(html).not.toContain('data-testid="completed-session-badge"');
    expect(html).toContain("Oct 10, 2026");
  });

  it("renders custom session name when provided and keeps date separate", () => {
    const namedSession = {
      ...completedSession,
      name: "Championship Finals",
    };
    const html = renderToStaticMarkup(
      <SessionManagerClient
        groupId={groupId}
        session={namedSession}
        players={players}
        attendance={attendance}
        startedRounds={startedRounds}
        initialProposal={null}
      />
    );

    expect(html).toContain("Championship Finals");
    expect(html).toContain("October 10, 2026");
  });

  it("renders back button to profile when isFromProfile is true", () => {
    const html = renderToStaticMarkup(
      <SessionManagerClient
        groupId={groupId}
        session={completedSession}
        players={players}
        attendance={attendance}
        startedRounds={startedRounds}
        initialProposal={null}
        isFromProfile={true}
      />
    );

    expect(html).toContain('aria-label="Go back to profile"');
    expect(html).toContain('title="Back to Profile"');
    expect(html).toContain('href="/players"');
  });

  it("does not include deleted players with no games played in Standings", () => {
    const playersWithDeleted: PlayerRecord[] = [
      ...players,
      { id: "p5", groupId, name: "Deleted Player", active: false, initialRating: 1200, rating: 1200, ratedGamesPlayed: 0 },
    ];
    const attendanceWithDeleted: AttendanceRecord[] = [
      ...attendance,
      { sessionId, playerId: "p5", joinedRound: 1, leftRound: null },
    ];

    const html = renderToStaticMarkup(
      <SessionManagerClient
        groupId={groupId}
        session={completedSession}
        players={playersWithDeleted}
        attendance={attendanceWithDeleted}
        startedRounds={startedRounds}
        initialProposal={null}
      />
    );

    expect(html).not.toContain("Deleted Player");
  });

  it("collapses cancelled pickup matches into a muted strip, formats names in Title Case, and collapses rounds beyond 3", () => {
    const mixedCasePlayers: PlayerRecord[] = [
      { id: "p1", groupId, name: "hayden", active: true, initialRating: 1200, rating: 1200, ratedGamesPlayed: 0 },
      { id: "p2", groupId, name: "DAN", active: true, initialRating: 1200, rating: 1200, ratedGamesPlayed: 0 },
      { id: "p3", groupId, name: "nathan", active: true, initialRating: 1200, rating: 1200, ratedGamesPlayed: 0 },
      { id: "p4", groupId, name: "frank", active: true, initialRating: 1200, rating: 1200, ratedGamesPlayed: 0 },
    ];

    const fourRounds: StartedRoundRecord[] = [1, 2, 3, 4].map((num) => ({
      round: {
        id: `rnd_${num}`,
        sessionId,
        roundNumber: num,
        status: "completed" as const,
        seed: 100 + num,
        scoreBreakdown: startedRounds[0]!.round.scoreBreakdown,
        createdAt: new Date("2026-10-10T14:05:00.000Z"),
        startedAt: new Date("2026-10-10T14:05:00.000Z"),
        completedAt: new Date("2026-10-10T14:25:00.000Z"),
        version: 1,
      },
      matches: [
        {
          id: `m_${num}`,
          roundId: `rnd_${num}`,
          courtNumber: 1,
          team1Score: 10,
          team2Score: 12,
          status: "completed" as const,
          completedAt: new Date("2026-10-10T14:25:00.000Z"),
          version: 1,
        },
        ...(num === 1
          ? [
              {
                id: "m_pickup_cancel",
                roundId: "rnd_1",
                courtNumber: 2,
                team1Score: null,
                team2Score: null,
                status: "cancelled" as const,
                completedAt: null,
                version: 1,
              },
            ]
          : []),
      ],
      matchPlayers: [
        { matchId: `m_${num}`, playerId: "p1", team: 1 as const, ratingBefore: null, ratingAfter: null },
        { matchId: `m_${num}`, playerId: "p4", team: 1 as const, ratingBefore: null, ratingAfter: null },
        { matchId: `m_${num}`, playerId: "p2", team: 2 as const, ratingBefore: null, ratingAfter: null },
        { matchId: `m_${num}`, playerId: "p3", team: 2 as const, ratingBefore: null, ratingAfter: null },
      ],
      sits: [],
    }));

    const html = renderToStaticMarkup(
      <SessionManagerClient
        groupId={groupId}
        session={{ ...completedSession, courtCount: 1 }}
        players={mixedCasePlayers}
        attendance={attendance}
        startedRounds={fourRounds}
        initialProposal={null}
      />
    );

    expect(html).toContain("1 cancelled");
    expect(html).toContain("Court 2 · Pickup — Cancelled");
    expect(html).toContain("Hayden");
    expect(html).toContain("Dan");
    expect(html).toContain("Dan &amp; Nathan def. Frank &amp; Hayden");
    expect(html).toContain("12–10");
    expect(html).toContain("+2 pts");
    expect(html).toContain("+3 tied matches ›");
    expect(html).toContain("+2 more players ›");
    expect(html).toContain("Show All 4 Rounds");
    expect(html).not.toContain("Round 4");
  });

  it("blocks starting while a court configuration RSC transition is still committing", () => {
    transitionMock.mockReturnValueOnce([false, () => {}]).mockReturnValueOnce([true, () => {}]);
    const html = renderToStaticMarkup(<SessionManagerClient
      groupId={groupId} session={{ ...completedSession, status: "active", endedAt: null, currentRoundNumber: 0 }}
      players={players} attendance={attendance} startedRounds={[]} canManage={true} isOrganizer={true}
      initialProposal={{ seed: 42, score: 0, scoreBreakdown: { playingTime: 0, consecutiveSit: 0, partnerRepeat: 0, skillBalance: 0, opponentRepeat: 0, tieBreak: 0, total: 0 }, courts: [{ courtNumber: 1, team1: ["p1", "p2"], team2: ["p3", "p4"] }], sitting: [] }}
    />);
    const start = html.match(/<button[^>]*>Start Round<\/button>/)?.[0];
    expect(start).toBeDefined();
    expect(start).toContain('disabled=""');
  });

  it("renders reshuffle matchups controls for organizer in proposed round state", () => {
    const activeSession: SessionRecord = {
      ...completedSession,
      status: "active",
      endedAt: null,
      currentRoundNumber: 0,
    };
    const proposal: RoundProposal = {
      seed: 42,
      score: 0,
      scoreBreakdown: { playingTime: 0, consecutiveSit: 0, partnerRepeat: 0, skillBalance: 0, opponentRepeat: 0, tieBreak: 0, total: 0 },
      courts: [
        { courtNumber: 1, team1: ["p1", "p2"], team2: ["p3", "p4"] },
      ],
      sitting: [],
    };

    const organizerHtml = renderToStaticMarkup(
      <SessionManagerClient
        groupId={groupId}
        session={activeSession}
        players={players}
        attendance={attendance}
        startedRounds={[]}
        initialProposal={proposal}
        canManage={true}
        isOrganizer={true}
      />
    );

    expect(organizerHtml).toContain("Reshuffle");
    expect(organizerHtml).toContain('data-testid="reshuffle-matchups-button"');

    const memberHtml = renderToStaticMarkup(
      <SessionManagerClient
        groupId={groupId}
        session={activeSession}
        players={players}
        attendance={attendance}
        startedRounds={[]}
        initialProposal={proposal}
        canManage={false}
        isOrganizer={false}
      />
    );

    expect(memberHtml).not.toContain("Reshuffle");
  });

  it("renders reshuffle matchups controls for organizer when round is in progress", () => {
    const activeSession: SessionRecord = {
      ...completedSession,
      status: "active",
      endedAt: null,
      currentRoundNumber: 1,
    };
    const inProgressRounds: StartedRoundRecord[] = [
      {
        round: {
          id: "rnd_1",
          sessionId,
          roundNumber: 1,
          status: "started",
          seed: 1234,
          scoreBreakdown: { playingTime: 0, consecutiveSit: 0, partnerRepeat: 0, skillBalance: 0, opponentRepeat: 0, tieBreak: 0, total: 0 },
          createdAt: new Date("2026-10-10T14:05:00.000Z"),
          startedAt: new Date("2026-10-10T14:05:00.000Z"),
          completedAt: null,
          version: 1,
        },
        matches: [
          {
            id: "m_1",
            roundId: "rnd_1",
            courtNumber: 1,
            team1Score: null,
            team2Score: null,
            status: "pending",
            completedAt: null,
            version: 1,
          },
        ],
        matchPlayers: [
          { matchId: "m_1", playerId: "p1", team: 1, ratingBefore: 1200, ratingAfter: 1210 },
          { matchId: "m_1", playerId: "p2", team: 1, ratingBefore: 1200, ratingAfter: 1210 },
          { matchId: "m_1", playerId: "p3", team: 2, ratingBefore: 1200, ratingAfter: 1190 },
          { matchId: "m_1", playerId: "p4", team: 2, ratingBefore: 1200, ratingAfter: 1190 },
        ],
        sits: [],
      },
    ];

    const organizerHtml = renderToStaticMarkup(
      <SessionManagerClient
        groupId={groupId}
        session={activeSession}
        players={players}
        attendance={attendance}
        startedRounds={inProgressRounds}
        initialProposal={null}
        canManage={true}
        isOrganizer={true}
      />
    );

    expect(organizerHtml).toContain("Reshuffle");
    expect(organizerHtml).toContain('data-testid="reshuffle-matchups-button"');
    expect(organizerHtml).not.toContain('data-testid="reshuffle-round-link"');
    expect(organizerHtml).not.toContain("Undo Round");

    const memberHtml = renderToStaticMarkup(
      <SessionManagerClient
        groupId={groupId}
        session={activeSession}
        players={players}
        attendance={attendance}
        startedRounds={inProgressRounds}
        initialProposal={null}
        canManage={false}
        isOrganizer={false}
      />
    );

    expect(memberHtml).not.toContain("Reshuffle");
  });

  it("renders 'Past Rounds' heading instead of 'Past Rounds History' when completed rounds exist", () => {
    const activeSession: SessionRecord = {
      ...completedSession,
      status: "active",
      endedAt: null,
      currentRoundNumber: 2,
    };

    const completedRound = {
      round: {
        id: "rnd_1",
        sessionId: "ses_1",
        roundNumber: 1,
        status: "completed" as const,
        seed: 1001,
        scoreBreakdown: { playingTime: 0, consecutiveSit: 0, partnerRepeat: 0, skillBalance: 0, opponentRepeat: 0, tieBreak: 0, total: 0 },
        createdAt: new Date(),
        startedAt: new Date(),
        completedAt: new Date(),
        version: 1,
      },
      matches: [],
      sits: [],
      matchPlayers: [],
    };

    const inProgressRound = {
      round: {
        id: "rnd_2",
        sessionId: "ses_1",
        roundNumber: 2,
        status: "started" as const,
        seed: 1002,
        scoreBreakdown: { playingTime: 0, consecutiveSit: 0, partnerRepeat: 0, skillBalance: 0, opponentRepeat: 0, tieBreak: 0, total: 0 },
        createdAt: new Date(),
        startedAt: new Date(),
        completedAt: null,
        version: 1,
      },
      matches: [],
      sits: [],
      matchPlayers: [],
    };

    const html = renderToStaticMarkup(
      <SessionManagerClient
        groupId={groupId}
        session={activeSession}
        players={players}
        attendance={attendance}
        startedRounds={[completedRound, inProgressRound]}
        initialProposal={null}
        canManage={true}
        isOrganizer={true}
      />
    );

    expect(html).toContain("Past Rounds");
    expect(html).not.toContain("Past Rounds History");
  });

  it("renders Session Settings button for organizer and member in active session", () => {
    const activeSession: SessionRecord = {
      ...completedSession,
      status: "active",
      endedAt: null,
      currentRoundNumber: 0,
    };

    const organizerHtml = renderToStaticMarkup(
      <SessionManagerClient
        groupId={groupId}
        session={activeSession}
        players={players}
        attendance={attendance}
        startedRounds={[]}
        initialProposal={null}
        canManage={true}
        isOrganizer={true}
      />
    );

    expect(organizerHtml).toContain("Session Settings");

    const memberHtml = renderToStaticMarkup(
      <SessionManagerClient
        groupId={groupId}
        session={activeSession}
        players={players}
        attendance={attendance}
        startedRounds={[]}
        initialProposal={null}
        canManage={false}
        isOrganizer={false}
      />
    );

    expect(memberHtml).toContain("Session Settings");
  });

  it("does not treat cancelled matches in started rounds as games in progress", () => {
    const activeSession: SessionRecord = {
      ...completedSession,
      status: "active",
      endedAt: null,
      currentRoundNumber: 1,
    };

    const startedRoundsWithCancelled: StartedRoundRecord[] = [
      {
        round: {
          id: "rnd_active",
          sessionId,
          roundNumber: 1,
          status: "started",
          seed: 1234,
          scoreBreakdown: { playingTime: 0, consecutiveSit: 0, partnerRepeat: 0, skillBalance: 0, opponentRepeat: 0, tieBreak: 0, total: 0 },
          createdAt: new Date("2026-10-10T14:05:00.000Z"),
          startedAt: new Date("2026-10-10T14:05:00.000Z"),
          completedAt: null,
          version: 1,
        },
        matches: [
          {
            id: "m_cancelled",
            roundId: "rnd_active",
            courtNumber: 1,
            team1Score: null,
            team2Score: null,
            status: "cancelled",
            completedAt: new Date("2026-10-10T14:10:00.000Z"),
            version: 2,
          },
        ],
        matchPlayers: [
          { matchId: "m_cancelled", playerId: "p1", team: 1, ratingBefore: 1200, ratingAfter: null },
          { matchId: "m_cancelled", playerId: "p2", team: 1, ratingBefore: 1200, ratingAfter: null },
          { matchId: "m_cancelled", playerId: "p3", team: 2, ratingBefore: 1200, ratingAfter: null },
          { matchId: "m_cancelled", playerId: "p4", team: 2, ratingBefore: 1200, ratingAfter: null },
        ],
        sits: [],
      },
    ];

    const html = renderToStaticMarkup(
      <SessionManagerClient
        groupId={groupId}
        session={activeSession}
        players={players}
        attendance={attendance}
        startedRounds={startedRoundsWithCancelled}
        initialProposal={null}
        canManage={true}
        isOrganizer={true}
      />
    );

    // Cancelled match badge is displayed
    expect(html).toContain("Cancelled");
    // In-progress warning modal should not be visible when no pending games remain
    expect(html).not.toContain('data-testid="end-session-dialog"');
    // Settings pill and overflow menu button are grouped in the top bar
    expect(html).toContain('aria-label="Session Settings"');
    expect(html).toContain('data-testid="session-options-menu-button"');
    expect(html.indexOf('aria-label="Session Settings"')).toBeLessThan(html.indexOf('data-testid="session-options-menu-button"'));
  });

  it("renders unified attendance toggle for managers and badges for non-managers", () => {
    const activeSession: SessionRecord = {
      ...completedSession,
      status: "active",
      endedAt: null,
      currentRoundNumber: 1,
    };

    // p1 is present, p2 has left
    const mixedAttendance: AttendanceRecord[] = [
      { sessionId, playerId: "p1", joinedRound: 1, leftRound: null },
      { sessionId, playerId: "p2", joinedRound: 1, leftRound: 1 },
      { sessionId, playerId: "p3", joinedRound: 1, leftRound: null },
      { sessionId, playerId: "p4", joinedRound: 1, leftRound: null },
    ];

    const managerHtml = renderToStaticMarkup(
      <SessionManagerClient
        groupId={groupId}
        session={activeSession}
        players={players}
        attendance={mixedAttendance}
        startedRounds={[]}
        initialProposal={null}
        canManage={true}
        isOrganizer={true}
        initialOpenSettingsModal={true}
      />
    );

    // Manager sees unified toggle with Present and Left options in one control
    expect(managerHtml).toContain('data-testid="attendance-toggle-Alice"');
    expect(managerHtml).toContain('data-testid="attendance-present-Alice"');
    expect(managerHtml).toContain('data-testid="attendance-left-Alice"');
    // Alice is present -> Present has aria-pressed="true", Left has aria-pressed="false"
    expect(managerHtml).toMatch(/<button[^>]*aria-pressed="true"[^>]*data-testid="attendance-present-Alice"/);
    expect(managerHtml).toMatch(/<button[^>]*aria-pressed="false"[^>]*data-testid="attendance-left-Alice"/);

    // Bob has left -> Left has aria-pressed="true", Present has aria-pressed="false"
    expect(managerHtml).toContain('data-testid="attendance-toggle-Bob"');
    expect(managerHtml).toMatch(/<button[^>]*aria-pressed="false"[^>]*data-testid="attendance-present-Bob"/);
    expect(managerHtml).toMatch(/<button[^>]*aria-pressed="true"[^>]*data-testid="attendance-left-Bob"/);

    // Manager can pin players in attendance list
    expect(managerHtml).toContain('data-testid="pin-player-Alice"');
    expect(managerHtml).toContain('data-testid="pin-player-Bob"');

    // Present and Not Present sections are separated with counts
    expect(managerHtml).toContain("Present (3)");
    expect(managerHtml).toContain("Not here / Left (1)");
    expect(managerHtml).toContain('data-testid="attendance-present-list"');
    expect(managerHtml).toContain('data-testid="attendance-not-present-list"');
    expect(managerHtml).toContain('id="tab-preferences"');

    // Manager can open the shared Add Player or Guest sheet mid-session through attendance tab
    expect(managerHtml).toContain('data-testid="open-add-player-sheet-button"');
    expect(managerHtml).toContain('aria-label="Add player or guest"');
    expect(managerHtml).not.toContain('id="guest-name-input"');

    const managerOpenGuestHtml = renderToStaticMarkup(
      <SessionManagerClient
        groupId={groupId}
        session={activeSession}
        players={players}
        attendance={mixedAttendance}
        startedRounds={[]}
        initialProposal={null}
        canManage={true}
        isOrganizer={true}
        initialOpenSettingsModal={true}
        initialAddGuestOpen={true}
      />
    );
    expect(managerOpenGuestHtml).toContain('data-testid="open-add-player-sheet-button"');
    expect(managerOpenGuestHtml).toContain("Add Player or Guest");
    expect(managerOpenGuestHtml).toContain('id="guest-name-input"');
    expect(managerOpenGuestHtml).toContain('aria-label="Guest player name"');
    expect(managerOpenGuestHtml).toContain('placeholder="Guest player name"');
    expect(managerOpenGuestHtml).toContain('data-testid="guest-rating-slider"');

    const nonManagerHtml = renderToStaticMarkup(
      <SessionManagerClient
        groupId={groupId}
        session={activeSession}
        players={players}
        attendance={mixedAttendance}
        startedRounds={[]}
        initialProposal={null}
        canManage={false}
        isOrganizer={false}
        initialOpenSettingsModal={true}
      />
    );

    // Non-manager cannot toggle attendance or pin players; sees read-only status and cannot add guest
    expect(nonManagerHtml).not.toContain('data-testid="attendance-toggle-Alice"');
    expect(nonManagerHtml).not.toContain('data-testid="pin-player-Alice"');
    expect(nonManagerHtml).not.toContain('id="session-guest-name"');
    expect(nonManagerHtml).toContain("Present");
    expect(nonManagerHtml).toContain("Left");
  });

  it("labels players who never arrived 'Not here' and players who left mid-session 'Left'", () => {
    const activeSession: SessionRecord = { ...completedSession, status: "active", endedAt: null, currentRoundNumber: 1 };
    const withLatecomer = [...players, { id: "p5", groupId, name: "Erin", active: true, initialRating: 1200, rating: 1200, ratedGamesPlayed: 0 }];
    const html = renderToStaticMarkup(
      <SessionManagerClient
        groupId={groupId}
        session={activeSession}
        players={withLatecomer}
        attendance={[
          { sessionId, playerId: "p1", joinedRound: 1, leftRound: null },
          { sessionId, playerId: "p2", joinedRound: 1, leftRound: 1 },
        ]}
        startedRounds={[]}
        initialProposal={null}
        canManage={true}
        isOrganizer={true}
        initialOpenSettingsModal={true}
      />
    );
    expect(html).toMatch(/data-testid="attendance-left-Erin"[^>]*>Not here<\/button>/);
    expect(html).toMatch(/data-testid="attendance-left-Bob"[^>]*>Left<\/button>/);
    expect(html).toContain("Not here / Left (4)");
  });

  it("turns the pin button black when pinned without displaying a little pin or text label next to the player name in session settings", () => {
    const activeSession: SessionRecord = {
      ...completedSession,
      status: "active",
      endedAt: null,
      currentRoundNumber: 1,
    };

    localStorage.setItem(`pickleball_pinned_players_${groupId}`, JSON.stringify([players[0].id]));

    const html = renderToStaticMarkup(
      <SessionManagerClient
        groupId={groupId}
        session={activeSession}
        players={players}
        attendance={[]}
        startedRounds={[]}
        initialProposal={null}
        canManage={true}
        isOrganizer={true}
        initialOpenSettingsModal={true}
      />
    );

    // Pin button shows Unpin Alice and pin badge on avatar when pinned
    expect(html).toContain('data-testid="pin-player-Alice"');
    expect(html).toContain('aria-label="Unpin Alice"');

    // No little pin icon or text label next to Alice's name
    expect(html).not.toContain('data-testid="pinned-indicator-Alice"');
    expect(html).not.toMatch(/Alice<\/span>\s*<span[^>]*>[^<]*Pinned<\/span>/);

    localStorage.removeItem(`pickleball_pinned_players_${groupId}`);
  });

  it("renders session settings tabs in correct order: Attendance, Court Configuration, Partners", () => {
    const activeSession: SessionRecord = {
      ...completedSession,
      status: "active",
      endedAt: null,
      currentRoundNumber: 1,
    };

    const managerHtml = renderToStaticMarkup(
      <SessionManagerClient
        groupId={groupId}
        session={activeSession}
        players={players}
        attendance={[]}
        startedRounds={[]}
        initialProposal={null}
        canManage={true}
        isOrganizer={true}
        initialOpenSettingsModal={true}
      />
    );

    // Verify tabs exist and labels match
    expect(managerHtml).toContain('id="tab-attendance"');
    expect(managerHtml).toContain('id="tab-court-config"');
    expect(managerHtml).toContain('id="tab-partners"');
    expect(managerHtml).toContain('id="tab-preferences"');
    expect(managerHtml).toContain(">Attendance<");
    expect(managerHtml).toContain(">Courts<");
    expect(managerHtml).toContain(">Partners<");
    expect(managerHtml).toContain(">Prefs<");
    expect(managerHtml).not.toContain('id="tab-synergies"');

    // Verify modal header & tabs container is static (shrink-0) and tab content container is scrollable (overflow-y-auto flex-1)
    expect(managerHtml).toContain("shrink-0 bg-surface");
    expect(managerHtml).toContain("flex-1 overflow-y-auto space-y-4");

    // Verify exact ordering in HTML: attendance -> court_config -> partners -> preferences
    const attendanceIndex = managerHtml.indexOf('id="tab-attendance"');
    const courtConfigIndex = managerHtml.indexOf('id="tab-court-config"');
    const partnersIndex = managerHtml.indexOf('id="tab-partners"');

    expect(attendanceIndex).toBeGreaterThan(-1);
    expect(courtConfigIndex).toBeGreaterThan(attendanceIndex);
    expect(partnersIndex).toBeGreaterThan(courtConfigIndex);

    // Verify non-manager only sees Attendance and Partners tabs
    const nonManagerHtml = renderToStaticMarkup(
      <SessionManagerClient
        groupId={groupId}
        session={activeSession}
        players={players}
        attendance={[]}
        startedRounds={[]}
        initialProposal={null}
        canManage={false}
        isOrganizer={false}
        initialOpenSettingsModal={true}
      />
    );

    expect(nonManagerHtml).toContain('id="tab-attendance"');
    expect(nonManagerHtml).toContain('id="tab-partners"');
    expect(nonManagerHtml).not.toContain('id="tab-court-config"');
    expect(nonManagerHtml).not.toContain('id="tab-synergies"');

    // Verify panels render for different tabs
    const courtConfigPanelHtml = renderToStaticMarkup(
      <SessionManagerClient
        groupId={groupId}
        session={activeSession}
        players={players}
        attendance={[]}
        startedRounds={[]}
        initialProposal={null}
        canManage={true}
        isOrganizer={true}
        initialOpenSettingsModal={true}
        initialSettingsModalTab="court_config"
      />
    );
    expect(courtConfigPanelHtml).toContain('id="tabpanel-court-config"');
    expect(courtConfigPanelHtml).toContain('data-testid="courts-live-capacity-banner"');
    expect(courtConfigPanelHtml).toContain("Active Courts");
    expect(courtConfigPanelHtml).toContain(">Done<");
    expect(courtConfigPanelHtml).toContain('aria-label="Players on court 1"');
    expect(courtConfigPanelHtml).not.toContain('data-testid="confirm-matchups-toggle"');

    const partnersPanelHtml = renderToStaticMarkup(
      <SessionManagerClient
        groupId={groupId}
        session={activeSession}
        players={players}
        attendance={[]}
        startedRounds={[]}
        initialProposal={null}
        canManage={true}
        isOrganizer={true}
        initialOpenSettingsModal={true}
        initialSettingsModalTab="partners"
      />
    );
    expect(partnersPanelHtml).toContain('id="tabpanel-partners"');
  });

  it("renders Matchup Confirmation setting toggle in session settings and supports preferences tab", () => {
    const activeSession: SessionRecord = {
      ...completedSession,
      status: "active",
      endedAt: null,
      currentRoundNumber: 1,
    };

    const prefPanelHtml = renderToStaticMarkup(
      <SessionManagerClient
        groupId={groupId}
        session={activeSession}
        players={players}
        attendance={[]}
        startedRounds={[]}
        initialProposal={null}
        canManage={true}
        isOrganizer={true}
        initialOpenSettingsModal={true}
        initialSettingsModalTab="preferences"
      />
    );

    expect(prefPanelHtml).toContain('id="tabpanel-preferences"');
    expect(prefPanelHtml).toContain("Matchup Confirmation");
    expect(prefPanelHtml).toContain('data-testid="confirm-matchups-toggle-pref"');
    expect(prefPanelHtml).toContain("Ask for confirmation before starting rounds.");
  });

  it("renders started and finished timestamps for completed games in a completed session", () => {
    const html = renderToStaticMarkup(
      <SessionManagerClient
        groupId={groupId}
        groupName="Downtown Club"
        session={completedSession}
        players={players}
        attendance={attendance}
        startedRounds={startedRounds}
        initialProposal={null}
        canManage={true}
        isOrganizer={true}
      />
    );

    expect(html).not.toContain("Started:");
    expect(html).not.toContain("Finished:");
    expect(html).toContain("20m");
    expect(html).toContain('dateTime="2026-10-10T14:05:00.000Z"');
    expect(html).toContain('dateTime="2026-10-10T14:25:00.000Z"');
  });

  it("renders compact summary timestamps and duration for finished games in past rounds of an active session", () => {
    const activeSession: SessionRecord = {
      ...completedSession,
      status: "active",
      endedAt: null,
      currentRoundNumber: 2,
    };

    const html = renderToStaticMarkup(
      <SessionManagerClient
        groupId={groupId}
        groupName="Downtown Club"
        session={activeSession}
        players={players}
        attendance={attendance}
        startedRounds={startedRounds}
        initialProposal={null}
        canManage={true}
        isOrganizer={true}
      />
    );

    expect(html).toContain("Past Rounds");
    expect(html).not.toContain("Started:");
    expect(html).not.toContain("Finished:");
    expect(html).toContain("20m");
    expect(html).toContain('dateTime="2026-10-10T14:05:00.000Z"');
    expect(html).toContain('dateTime="2026-10-10T14:25:00.000Z"');
  });

  it("renders guided court choice card on main screen when session is over capacity", () => {
    // 5 players present, but session configured for 2 courts with default [4, 4] = 8 capacity
    const fivePlayers: PlayerRecord[] = [
      { id: "p1", groupId, name: "Alice", active: true, initialRating: 1200, rating: 1210, ratedGamesPlayed: 1 },
      { id: "p2", groupId, name: "Bob", active: true, initialRating: 1200, rating: 1210, ratedGamesPlayed: 1 },
      { id: "p3", groupId, name: "Charlie", active: true, initialRating: 1200, rating: 1190, ratedGamesPlayed: 1 },
      { id: "p4", groupId, name: "Dave", active: true, initialRating: 1200, rating: 1190, ratedGamesPlayed: 1 },
      { id: "p5", groupId, name: "Eve", active: true, initialRating: 1200, rating: 1200, ratedGamesPlayed: 1 },
    ];
    const fiveAttendance: AttendanceRecord[] = fivePlayers.map((p) => ({
      sessionId,
      playerId: p.id,
      joinedRound: 1,
      leftRound: null,
    }));
    const overCapacitySession: SessionRecord = {
      id: sessionId,
      groupId,
      courtCount: 2,
      courtPlayerCounts: [4, 4],
      status: "active",
      startedAt: new Date("2026-10-10T14:00:00.000Z"),
      endedAt: null,
      currentRoundNumber: 1,
      version: 1,
    };

    const html = renderToStaticMarkup(
      <SessionManagerClient
        groupId={groupId}
        groupName="Downtown Club"
        session={overCapacitySession}
        players={fivePlayers}
        attendance={fiveAttendance}
        startedRounds={[]}
        initialProposal={null}
        canManage={true}
        isOrganizer={true}
      />
    );

    expect(html).toContain('data-testid="court-adjustment-modal"');
    expect(html).toContain("5 PLAYERS · 2 COURTS");
    expect(html).toContain("Choose a format");
    expect(html).toContain('data-testid="court-adjustment-choice-doubles_rotate"');
    expect(html).toContain('data-testid="court-adjustment-choice-all_active"');
    expect(html).toContain("Doubles");
    expect(html).toContain("2v1 + Singles");
    expect(html).toContain("Custom court setup →");
  });

  it("does not count cancelled games towards player games played or all-cancelled rounds towards round counts", () => {
    const roundsWithAllCancelledRound: StartedRoundRecord[] = [
      startedRounds[0]!,
      {
        round: {
          ...startedRounds[0]!.round,
          id: "rnd_2_cancelled",
          roundNumber: 2,
        },
        matches: [
          {
            id: "m_r2_cancelled",
            roundId: "rnd_2_cancelled",
            courtNumber: 1,
            team1Score: null,
            team2Score: null,
            status: "cancelled",
            completedAt: null,
            version: 1,
          },
        ],
        matchPlayers: [
          { matchId: "m_r2_cancelled", playerId: "p1", team: 1, ratingBefore: null, ratingAfter: null },
          { matchId: "m_r2_cancelled", playerId: "p2", team: 1, ratingBefore: null, ratingAfter: null },
          { matchId: "m_r2_cancelled", playerId: "p3", team: 2, ratingBefore: null, ratingAfter: null },
          { matchId: "m_r2_cancelled", playerId: "p4", team: 2, ratingBefore: null, ratingAfter: null },
        ],
        sits: [],
      },
    ];

    const html = renderToStaticMarkup(
      <SessionManagerClient
        groupId={groupId}
        groupName="Downtown Club"
        session={completedSession}
        players={players}
        attendance={attendance}
        startedRounds={roundsWithAllCancelledRound}
        initialProposal={null}
        canManage={true}
        isOrganizer={true}
        currentViewerPlayerId="p1"
      />
    );

    // Only 1 round had non-cancelled games, so round count is 1 (not 2)
    expect(html).toContain("1 completed game across 1 round");
    expect(html).toContain("All (1)");
    expect(html).not.toContain("All (2)");
    // Cancelled game in round 2 does not count towards p1's games played
    expect(html).toContain(">1</strong> game");
    expect(html).not.toContain(">2</strong> games");
  });
});



