import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import GroupDashboardPage from "@/app/g/[groupId]/(dashboard)/page";
import GroupPlayersPage from "@/app/g/[groupId]/players/page";
import ActiveSessionPage from "@/app/g/[groupId]/sessions/[sessionId]/page";
import NewSessionPage from "@/app/g/[groupId]/sessions/new/page";
import { PublicGroupList } from "@/components/players/public-group-list";
import { InMemoryRepositories } from "@/test-support/in-memory-repositories";
import * as actionContext from "@/app/actions/action-context";
import { getGuestPlayerIdForGroup } from "@/lib/auth/guest-session";
import { parseGroupOrganizerPermissions } from "@/lib/auth/group-permissions";
import { setTestDependencies } from "@/lib/server/dependencies";

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: vi.fn(),
    replace: vi.fn(),
    refresh: vi.fn(),
  }),
  redirect: vi.fn((url: string) => {
    throw new Error(`REDIRECT:${url}`);
  }),
}));

vi.mock("@/app/actions/action-context", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/app/actions/action-context")>();
  return {
    ...actual,
    getActivePlayerAccountId: vi.fn(),
    requireOrganizer: vi.fn(),
    requirePlayer: vi.fn(),
  };
});

vi.mock("@/lib/auth/guest-session", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/auth/guest-session")>();
  return { ...actual, getGuestPlayerIdForGroup: vi.fn(async () => null) };
});

describe("Player View for Groups and Sessions", () => {
  const hostAccountId = "acc_host";
  const memberAccountId = "acc_member";
  const nonMemberAccountId = "acc_outsider";
  const groupId = "grp_test";
  const activeSessionId = "ses_active";

  beforeEach(() => {
    vi.mocked(actionContext.getActivePlayerAccountId).mockResolvedValue(memberAccountId);
  });

  afterEach(() => {
    setTestDependencies(null);
    vi.clearAllMocks();
  });

  function createTestRepository(options?: { activeSession?: boolean; activeRound?: boolean; isPublic?: boolean }) {
    return new InMemoryRepositories({
      groups: [
        {
          id: groupId,
          name: "Pickleball Squad",
          createdAt: new Date(),
          isPublic: options?.isPublic ?? true,
          ownerAccountId: hostAccountId,
        },
      ],
      playerAccounts: [
        {
          id: hostAccountId,
          username: "host_pro",
          name: "Host Pro",
          passwordHash: "hash",
          skillLevel: "advanced",
          initialRating: 1200,
          createdAt: new Date(),
        },
        {
          id: memberAccountId,
          username: "member_joe",
          name: "Member Joe",
          passwordHash: "hash",
          skillLevel: "intermediate",
          initialRating: 1000,
          createdAt: new Date(),
        },
        {
          id: nonMemberAccountId,
          username: "outsider_bob",
          name: "Outsider Bob",
          passwordHash: "hash",
          skillLevel: "beginner",
          initialRating: 900,
          createdAt: new Date(),
        },
      ],
      players: [
        {
          id: "p_host",
          groupId,
          name: "Host Pro",
          initialRating: 1200,
          rating: 1200,
          ratedGamesPlayed: 10,
          active: true,
          accountId: hostAccountId,
          username: "host_pro",
        },
        {
          id: "p_member",
          groupId,
          name: "Member Joe",
          initialRating: 1000,
          rating: 1000,
          ratedGamesPlayed: 5,
          active: true,
          accountId: memberAccountId,
          username: "member_joe",
        },
        {
          id: "p_other",
          groupId,
          name: "Other Player",
          initialRating: 1000,
          rating: 1000,
          ratedGamesPlayed: 2,
          active: true,
          accountId: null,
        },
      ],
      sessions: options?.activeSession
        ? [
            {
              id: activeSessionId,
              groupId,
              startedAt: new Date(),
              endedAt: null,
              status: "active",
              courtCount: 2,
              currentRoundNumber: 1,
              version: 1,
            },
          ]
        : [],
      rounds: options?.activeRound
        ? [
            {
              id: "rnd_1",
              sessionId: activeSessionId,
              roundNumber: 1,
              status: "started",
              seed: 1234,
              scoreBreakdown: {
                playingTime: 0,
                consecutiveSit: 0,
                partnerRepeat: 0,
                skillBalance: 0,
                opponentRepeat: 0,
                tieBreak: 0,
                total: 0,
              },
              createdAt: new Date(),
              startedAt: new Date(),
              completedAt: null,
              version: 1,
            },
          ]
        : [],
      matches: options?.activeRound
        ? [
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
          ]
        : [],
      matchPlayers: options?.activeRound
        ? [
            {
              matchId: "m_1",
              playerId: "p_host",
              team: 1,
              ratingBefore: null,
              ratingAfter: null,
            },
            {
              matchId: "m_1",
              playerId: "p_member",
              team: 2,
              ratingBefore: null,
              ratingAfter: null,
            },
          ]
        : [],
    });
  }

  describe("GroupDashboardPage", () => {
    it("allows a group member to view the dashboard with read-only permissions", async () => {
      const repo = createTestRepository();
      setTestDependencies({ repository: repo });

      const pageJsx = await GroupDashboardPage({ params: Promise.resolve({ groupId }) });
      const html = renderToStaticMarkup(pageJsx);

      // Can see group info and roster
      expect(html).toContain("Pickleball Squad");
      expect(html).toContain("Member Joe");
      expect(html).toContain("Host Pro");
      expect(html).toContain("Other Player");

      // Cannot see group ID
      expect(html).not.toContain("Group ID");
      expect(html).not.toContain("••••••••••••••••");

      // Cannot change privacy settings
      expect(html).not.toContain("group-visibility-toggle");
      expect(html).not.toContain("Make private");
      expect(html).not.toContain("Make public");

      // Cannot see delete group menu
      expect(html).not.toContain("Delete Group");

      // Cannot start sessions
      expect(html).not.toContain("Start New Session");
      expect(html).toContain("No Active Session");

      // Cannot add people via username form
      expect(html).not.toContain("Find player by username");
      expect(html).not.toContain("Find &amp; Add");

      // Group name editor is not editable
      expect(html).not.toContain("Edit group name");
    });

    it("allows organizers to see organizer controls and start sessions", async () => {
      vi.mocked(actionContext.getActivePlayerAccountId).mockResolvedValue(hostAccountId);
      const repo = createTestRepository();
      setTestDependencies({ repository: repo });

      const pageJsx = await GroupDashboardPage({ params: Promise.resolve({ groupId }) });
      const html = renderToStaticMarkup(pageJsx);

      // Organizer actions visible on dashboard
      expect(html).toContain("Start New Session");
      expect(html).toContain('data-testid="open-add-player-modal-button"');
      expect(html).toContain('aria-label="Group settings"');
      expect(html).toContain("data-testid=\"group-privacy-badge\"");

      // Inline editing controls removed from main group header
      expect(html).not.toContain("group-visibility-toggle");
      expect(html).not.toContain("Edit group name");
    });

    it("displays compact active session and current matchups to members", async () => {
      const repo = createTestRepository({ activeSession: true, activeRound: true });
      setTestDependencies({ repository: repo });

      const pageJsx = await GroupDashboardPage({ params: Promise.resolve({ groupId }) });
      const html = renderToStaticMarkup(pageJsx);

      expect(html).toContain(">Live Session<");
      expect(html).toContain("· R1");
      expect(html).toContain('data-testid="current-matchups"');
      // Every court is listed in full; no clipped inner scroll box
      expect(html).not.toMatch(/data-testid="current-matchups" class="[^"]*max-h-/);
      expect(html).toContain("Court 1:");
      expect(html).toContain("Host Pro");
      expect(html).toContain("Member Joe");
      expect(html).toContain(">View →<");
      expect(html).not.toContain("Current Matchups");
      expect(html).not.toContain("Resume Session →");
      expect(html).not.toContain("End Session");
    });

    it("renders current matchups above the card overlay link and marks the viewer's own court", async () => {
      const repo = createTestRepository({ activeSession: true, activeRound: true });
      setTestDependencies({ repository: repo });

      const pageJsx = await GroupDashboardPage({ params: Promise.resolve({ groupId }) });
      const html = renderToStaticMarkup(pageJsx);

      expect(html).toContain('data-testid="active-session-overlay-link"');
      expect(html).toContain('data-testid="current-matchups"');
      // The matchups wrapper sits visually above the card overlay link but passes clicks through to it
      expect(html).toMatch(/data-testid="current-matchups" class="[^"]*relative z-20 pointer-events-none/);
      // The signed-in member is playing on Court 1, so that court is tagged for them
      expect(html).toMatch(/data-viewer-match="true"[^>]*>.*?Court 1:.*?You&#x27;re here/);
      // Pending court highlights which team serves first matching getFirstServingTeam
      expect(html).toContain('data-serving-first="true"');
      expect(html).toContain("· Serves");
    });

    it("renders compact regular active session card matching Open Play for organizers", async () => {
      vi.mocked(actionContext.getActivePlayerAccountId).mockResolvedValue(hostAccountId);
      const repo = createTestRepository({ activeSession: true, activeRound: true });
      setTestDependencies({ repository: repo });

      const pageJsx = await GroupDashboardPage({ params: Promise.resolve({ groupId }) });
      const html = renderToStaticMarkup(pageJsx);

      expect(html).toContain(">Live Session<");
      expect(html).toContain(">View →<");
      expect(html).toContain('data-testid="end-session-now-button"');
      expect(html).toContain("motion-safe:animate-pulse");
      expect(html).not.toContain("Resume Session →");
      expect(html).not.toContain("Active Game");
      expect(html).not.toContain("In Play");
    });

    it("renders compact single-row Open Play status card with View CTA and inline End button for organizers when no games played", async () => {
      vi.mocked(actionContext.getActivePlayerAccountId).mockResolvedValue(hostAccountId);
      const repo = createTestRepository({ activeSession: true, activeRound: true });
      const session = await repo.getSession(activeSessionId);
      if (session) {
        await repo.updateSession({ ...session, type: "open_play" }, session.version);
      }
      setTestDependencies({ repository: repo });

      const pageJsx = await GroupDashboardPage({ params: Promise.resolve({ groupId }) });
      const html = renderToStaticMarkup(pageJsx);

      expect(html).toContain('data-testid="active-session-card"');
      expect(html).toMatch(/<header class="[^"]*border-2 border-black/);
      expect(html).toMatch(/<section data-testid="active-session-card" class="[^"]*bg-accent-soft border-2 border-black/);
      expect(html).not.toMatch(/<header class="[^"]*border-\[3px\]/);
      expect(html).not.toMatch(/<section data-testid="active-session-card" class="[^"]*border-\[3px\]/);
      expect(html).toContain(">Open Play<");
      expect(html).toContain(">View →<");
      expect(html).toContain('data-testid="end-session-now-button"');
      expect(html).toContain('aria-label="End session"');
      expect(html).toContain("<rect");
      expect(html).not.toContain(">End</button>");
      expect(html).toContain("motion-safe:animate-pulse");
      expect(html).not.toContain("Open Play In Progress");
      expect(html).not.toContain("Manage Open Play →");
      expect(html).not.toContain("View Open Play →");
      expect(html).not.toContain("Recent Games");
      expect(html).not.toContain('data-testid="open-play-latest-game"');
      expect(html).not.toContain("Casual Games");
      expect(html).not.toContain("Check in and submit games.");
    });

    it("renders only the single latest completed game inside the Open Play status card", async () => {
      vi.mocked(actionContext.getActivePlayerAccountId).mockResolvedValue(hostAccountId);
      const repo = createTestRepository({ activeSession: true, activeRound: true });
      const session = await repo.getSession(activeSessionId);
      if (session) {
        await repo.updateSession({ ...session, type: "open_play" }, session.version);
      }
      const firstMatch = await repo.getMatch("m_1");
      if (firstMatch) {
        await repo.updateMatch({
          ...firstMatch,
          status: "completed",
          team1Score: 11,
          team2Score: 7,
          completedAt: new Date("2026-04-01T10:15:00Z"),
        }, firstMatch.version);
      }
      await repo.insertMatch(
        {
          id: "m_2",
          roundId: "rnd_1",
          courtNumber: 2,
          status: "completed",
          team1Score: 11,
          team2Score: 9,
          completedAt: new Date("2026-04-01T10:30:00Z"),
          version: 1,
        },
        [
          { matchId: "m_2", playerId: "p_member", team: 1, ratingBefore: null, ratingAfter: null },
          { matchId: "m_2", playerId: "p_other", team: 2, ratingBefore: null, ratingAfter: null },
        ],
      );
      setTestDependencies({ repository: repo });

      const pageJsx = await GroupDashboardPage({ params: Promise.resolve({ groupId }) });
      const html = renderToStaticMarkup(pageJsx);

      expect(html).toContain('data-testid="open-play-latest-game"');
      expect(html).toMatch(/data-testid="open-play-latest-game" class="[^"]*pointer-events-none/);
      expect(html).toContain("Last:");
      expect(html).toContain("11–9");
      expect(html).not.toContain("11–7");
      expect(html).not.toContain("Recent Games");
    });

    it("displays custom session name on the Open Play banner when renamed", async () => {
      vi.mocked(actionContext.getActivePlayerAccountId).mockResolvedValue(hostAccountId);
      const repo = createTestRepository({ activeSession: true, activeRound: true });
      const session = await repo.getSession(activeSessionId);
      if (session) {
        await repo.updateSession({ ...session, type: "open_play", name: "Friday Night Open Play" }, session.version);
      }
      setTestDependencies({ repository: repo });

      const pageJsx = await GroupDashboardPage({ params: Promise.resolve({ groupId }) });
      const html = renderToStaticMarkup(pageJsx);

      expect(html).toContain(">Friday Night Open Play<");
      expect(html).not.toContain(">Open Play<");
    });

    it("makes the active session in progress card clickable anywhere to open the session", async () => {
      const repo = createTestRepository({ activeSession: true, activeRound: true });
      setTestDependencies({ repository: repo });

      const pageJsx = await GroupDashboardPage({ params: Promise.resolve({ groupId }) });
      const html = renderToStaticMarkup(pageJsx);

      expect(html).toContain('data-testid="active-session-card"');
      expect(html).toContain("cursor-pointer");
      expect(html).toContain('data-testid="active-session-overlay-link"');
      expect(html).toContain("absolute inset-0 z-10");
      expect(html).toContain(`href="/g/${groupId}/sessions/${activeSessionId}"`);
    });

    it("makes the open play in progress card clickable anywhere to open the session", async () => {
      vi.mocked(actionContext.getActivePlayerAccountId).mockResolvedValue(hostAccountId);
      const repo = createTestRepository({ activeSession: true, activeRound: true });
      const session = await repo.getSession(activeSessionId);
      if (session) {
        await repo.updateSession({ ...session, type: "open_play" }, session.version);
      }
      setTestDependencies({ repository: repo });

      const pageJsx = await GroupDashboardPage({ params: Promise.resolve({ groupId }) });
      const html = renderToStaticMarkup(pageJsx);

      expect(html).toContain('data-testid="active-session-card"');
      expect(html).toContain("cursor-pointer");
      expect(html).toContain('data-testid="active-session-overlay-link"');
      expect(html).toContain("absolute inset-0 z-10");
      expect(html).toContain(`href="/g/${groupId}/sessions/${activeSessionId}"`);
    });

    it("does not render non-button drop shadows on the group dashboard sections or header", async () => {
      const repo = createTestRepository({ activeSession: true, activeRound: true });
      setTestDependencies({ repository: repo });

      const pageJsx = await GroupDashboardPage({ params: Promise.resolve({ groupId }) });
      const html = renderToStaticMarkup(pageJsx);

      expect(html).not.toContain("shadow-[6px_6px_0px_0px_#000]");
      expect(html).not.toMatch(/<header[^>]*shadow-/);
      expect(html).toMatch(/<section[^>]*data-testid="active-session-card"[^>]*shadow-\[3px_3px_0px_0px_#000\]/); // clickable session banner keeps offset shadow
      expect(html).not.toMatch(/<section[^>]*data-testid="weekly-training-card"[^>]*shadow-/);
      expect(html).not.toMatch(/<section[^>]*aria-label="Group roster"[^>]*shadow-/);
      expect(html).toContain("shadow-[2px_2px_0px_0px_#000]"); // buttons keep shadow
    });

    it("allows non-members to view a public group but hides active/past sessions and shows join card", async () => {
      vi.mocked(actionContext.getActivePlayerAccountId).mockResolvedValue(nonMemberAccountId);
      const repo = createTestRepository({ activeSession: true, activeRound: true, isPublic: true });
      setTestDependencies({ repository: repo });

      const pageJsx = await GroupDashboardPage({ params: Promise.resolve({ groupId }) });
      const html = renderToStaticMarkup(pageJsx);

      // Can see group info and roster
      expect(html).toContain("Pickleball Squad");
      expect(html).toContain("Member Joe");
      expect(html).toContain("Host Pro");

      // Cannot see active session or matchups
      expect(html).not.toContain("Live Session");
      expect(html).not.toContain("Current Matchups");
      expect(html).not.toContain("Court 1");
      expect(html).not.toContain("Past Sessions");

      // Shows join card
      expect(html).toContain("Join Pickleball Squad");
      expect(html).toContain("Join Group Now");
    });

    it("allows unauthenticated visitors to view a public group with sign in prompt", async () => {
      vi.mocked(actionContext.getActivePlayerAccountId).mockResolvedValue(null);
      const repo = createTestRepository({ activeSession: true, isPublic: true });
      setTestDependencies({ repository: repo });

      const pageJsx = await GroupDashboardPage({ params: Promise.resolve({ groupId }) });
      const html = renderToStaticMarkup(pageJsx);

      expect(html).toContain("Pickleball Squad");
      expect(html).toContain("Member Joe");
      expect(html).not.toContain("Live Session");
      expect(html).toContain("Sign In to Join Group");
    });

    it("redirects non-members of private groups to /players", async () => {
      vi.mocked(actionContext.getActivePlayerAccountId).mockResolvedValue(nonMemberAccountId);
      const repo = createTestRepository({ isPublic: false });
      setTestDependencies({ repository: repo });

      await expect(
        GroupDashboardPage({ params: Promise.resolve({ groupId }) })
      ).rejects.toThrow("REDIRECT:/players");
    });

    it("redirects unauthenticated visitors of private groups to /player-login", async () => {
      vi.mocked(actionContext.getActivePlayerAccountId).mockResolvedValue(null);
      const repo = createTestRepository({ isPublic: false });
      setTestDependencies({ repository: repo });

      await expect(
        GroupDashboardPage({ params: Promise.resolve({ groupId }) })
      ).rejects.toThrow(`REDIRECT:/player-login?next=%2Fg%2F${groupId}`);
    });
  });

  describe("ActiveSessionPage", () => {
    it("allows group members to view live session without management controls", async () => {
      const repo = createTestRepository({ activeSession: true, activeRound: true });
      setTestDependencies({ repository: repo });

      const pageJsx = await ActiveSessionPage({
        params: Promise.resolve({ groupId, sessionId: activeSessionId }),
      });
      const html = renderToStaticMarkup(pageJsx);

      // Shows current games and matchups
      expect(html).toContain("Court 1");
      expect(html).toContain("Host Pro");
      expect(html).toContain("Member Joe");
      expect(html).toContain("Live Games");

      // Session Settings is available to view roster, partner requests, and court configuration, but no management controls
      expect(html).toContain("Session Settings");
      expect(html).not.toContain("End Session");
      expect(html).not.toContain("+ Add Game");

      // No score input fields or save buttons
      expect(html).not.toContain('type="number"');
      expect(html).not.toContain("Save Result");
      expect(html).not.toContain("Cancel match");
      expect(html).not.toContain("Next Round");
      expect(html).not.toContain("Undo Round");
    });

    it("loads pairSynergies for roster accounts when a round is in progress", async () => {
      const [acc1, acc2] = hostAccountId < memberAccountId ? [hostAccountId, memberAccountId] : [memberAccountId, hostAccountId];
      const repo = createTestRepository({ activeSession: true, activeRound: true });
      await repo.replaceSynergyState([
        {
          accountId1: acc1,
          accountId2: acc2,
          matchesPlayed: 7,
          wins: 5,
          synergyScore: 22,
          weightSum: 5.0,
          contributionSum: 2.0,
          weightSqSum: 4.0,
          updatedAt: new Date(),
        },
      ]);
      setTestDependencies({ repository: repo });

      const pageJsx = await ActiveSessionPage({
        params: Promise.resolve({ groupId, sessionId: activeSessionId }),
      });
      const clientProps = pageJsx.props.children.props;
      expect(clientProps.initialProposal).toBeNull();
      expect(clientProps.pairSynergies).toEqual({
        [JSON.stringify([acc1, acc2])]: { score: 22, matchesPlayed: 7 },
      });
    });

    it("sends signed-in non-members to the join page, then on to the shared session", async () => {
      vi.mocked(actionContext.getActivePlayerAccountId).mockResolvedValue(nonMemberAccountId);
      const repo = createTestRepository({ activeSession: true });
      setTestDependencies({ repository: repo });

      await expect(
        ActiveSessionPage({
          params: Promise.resolve({ groupId, sessionId: activeSessionId }),
        })
      ).rejects.toThrow(`REDIRECT:/g/${groupId}/join?next=${encodeURIComponent(`/g/${groupId}/sessions/${activeSessionId}`)}`);
    });

    it("allows members to view completed sessions with full page info and back button", async () => {
      const completedSessionId = "ses_completed";
      const repo = new InMemoryRepositories({
        groups: [
          {
            id: groupId,
            name: "Pickleball Squad",
            createdAt: new Date(),
            isPublic: true,
            ownerAccountId: hostAccountId,
          },
        ],
        playerAccounts: [
          {
            id: hostAccountId,
            username: "host_pro",
            name: "Host Pro",
            passwordHash: "hash",
            skillLevel: "advanced",
            initialRating: 1200,
            createdAt: new Date(),
          },
          {
            id: memberAccountId,
            username: "member_joe",
            name: "Member Joe",
            passwordHash: "hash",
            skillLevel: "intermediate",
            initialRating: 1000,
            createdAt: new Date(),
          },
        ],
        players: [
          {
            id: "p_host",
            groupId,
            name: "Host Pro",
            initialRating: 1200,
            rating: 1200,
            ratedGamesPlayed: 10,
            active: true,
            accountId: hostAccountId,
            username: "host_pro",
          },
          {
            id: "p_member",
            groupId,
            name: "Member Joe",
            initialRating: 1000,
            rating: 1000,
            ratedGamesPlayed: 5,
            active: true,
            accountId: memberAccountId,
            username: "member_joe",
          },
        ],
        sessions: [
          {
            id: completedSessionId,
            groupId,
            startedAt: new Date("2026-10-10T14:00:00Z"),
            endedAt: new Date("2026-10-10T15:30:00Z"),
            status: "completed",
            courtCount: 1,
            currentRoundNumber: 1,
            version: 2,
          },
        ],
        rounds: [
          {
            id: "rnd_c1",
            sessionId: completedSessionId,
            roundNumber: 1,
            status: "completed",
            seed: 999,
            scoreBreakdown: {
              playingTime: 0,
              consecutiveSit: 0,
              partnerRepeat: 0,
              skillBalance: 0,
              opponentRepeat: 0,
              tieBreak: 0,
              total: 0,
            },
            createdAt: new Date(),
            startedAt: new Date(),
            completedAt: new Date(),
            version: 1,
          },
        ],
        matches: [
          {
            id: "m_c1",
            roundId: "rnd_c1",
            courtNumber: 1,
            team1Score: 11,
            team2Score: 9,
            status: "completed",
            completedAt: new Date(),
            version: 2,
          },
        ],
        matchPlayers: [
          { matchId: "m_c1", playerId: "p_host", team: 1, ratingBefore: 1200, ratingAfter: 1208 },
          { matchId: "m_c1", playerId: "p_member", team: 2, ratingBefore: 1000, ratingAfter: 992 },
        ],
      });
      setTestDependencies({ repository: repo });

      const pageJsx = await ActiveSessionPage({
        params: Promise.resolve({ groupId, sessionId: completedSessionId }),
      });
      const html = renderToStaticMarkup(pageJsx);

      // Does not redirect, renders completed session view
      expect(html).toContain("Oct 10, 2026");
      expect(html).not.toContain('data-testid="completed-session-badge"');

      // Back button returning to group
      expect(html).toContain('title="Back to Group"');
      expect(html).toContain('aria-label="Go back"');

      // Overview stats
      expect(html).toContain("Court");
      expect(html).toContain("Round");
      expect(html).toContain("Game");
      expect(html).toContain("Players");

      // Standings
      expect(html).toContain("Standings");
      expect(html).toContain("Host Pro");
      expect(html).toContain("Member Joe");

      // Rounds
      expect(html).toContain("Rounds");
      expect(html).toContain("Round 1");
      expect(html).toContain("Court 1");
      expect(html).toContain("11–9");
    });
  });

  describe("GroupPlayersPage", () => {
    it("renders roster in read-only mode for members", async () => {
      const repo = createTestRepository();
      setTestDependencies({ repository: repo });

      const pageJsx = await GroupPlayersPage({ params: Promise.resolve({ groupId }) });
      const html = renderToStaticMarkup(pageJsx);

      // Shows roster
      expect(html).toContain("Pickleball Squad Roster");
      expect(html).toContain("Member Joe");
      expect(html).toContain("Host Pro");

      // No Add Player form
      expect(html).not.toContain("Add Player");
      expect(html).not.toContain("player-name-input");

      // No Delete button
      expect(html).not.toContain("Delete");
    });
    it("allows non-members to view the roster of a public group in read-only mode", async () => {
      vi.mocked(actionContext.getActivePlayerAccountId).mockResolvedValue(nonMemberAccountId);
      const repo = createTestRepository({ isPublic: true });
      setTestDependencies({ repository: repo });

      const pageJsx = await GroupPlayersPage({ params: Promise.resolve({ groupId }) });
      const html = renderToStaticMarkup(pageJsx);

      expect(html).toContain("Pickleball Squad Roster");
      expect(html).toContain("Member Joe");
      expect(html).not.toContain("Add Player");
    });

    it("redirects non-members of private groups trying to view roster", async () => {
      vi.mocked(actionContext.getActivePlayerAccountId).mockResolvedValue(nonMemberAccountId);
      const repo = createTestRepository({ isPublic: false });
      setTestDependencies({ repository: repo });

      await expect(
        GroupPlayersPage({ params: Promise.resolve({ groupId }) })
      ).rejects.toThrow("REDIRECT:/players");
    });
  });

  describe("NewSessionPage", () => {
    it("redirects non-organizer player back to group dashboard", async () => {
      const repo = createTestRepository();
      setTestDependencies({ repository: repo });
      vi.mocked(actionContext.requireOrganizer).mockRejectedValue(new Error("Unauthorized"));

      await expect(
        NewSessionPage({ params: Promise.resolve({ groupId }) })
      ).rejects.toThrow(`REDIRECT:/g/${groupId}`);
    });
  });

  describe("PublicGroupList", () => {
    it("renders tappable group card link and Join button with cursor-pointer", () => {
      const groups = [
        {
          id: "grp_1",
          name: "Open Play Pickleball",
          playerCount: 12,
          isMember: false,
        },
        {
          id: "grp_2",
          name: "Competitive Club",
          playerCount: 8,
          isMember: true,
        },
      ];

      const html = renderToStaticMarkup(
        <PublicGroupList groups={groups} isSignedIn={true} />
      );

      // Cards link to group page directly without View Group button
      expect(html).toContain('href="/g/grp_1"');
      expect(html).toContain('href="/g/grp_2"');
      expect(html).not.toContain("View Group");

      // Join button rendered for non-members and contains cursor-pointer
      expect(html).toContain("Join");
      expect(html).toContain("cursor-pointer");

      // Member badge rendered next to group name for non-organizer members
      expect(html).toContain("Member");
    });

    it("renders Host badge on group card for hosts", () => {
      const groups = [
        {
          id: "grp_host",
          name: "Host Club",
          playerCount: 5,
          isMember: true,
          isHost: true,
        },
      ];

      const html = renderToStaticMarkup(
        <PublicGroupList groups={groups} isSignedIn={true} />
      );

      expect(html).toContain("Host");
      expect(html).not.toContain("View Group");
    });

    it("renders Organizer badge for organizers", () => {
      const groups = [
        {
          id: "grp_org",
          name: "Organizer Club",
          playerCount: 5,
          isMember: true,
          isHost: false,
          isOrganizer: true,
        },
      ];

      const html = renderToStaticMarkup(
        <PublicGroupList groups={groups} isSignedIn={true} />
      );

      expect(html).toContain("Organizer");
      expect(html).not.toContain("View Group");
    });
  });

  describe("start open play follows the group policy (#226)", () => {
    async function dashboardFor(accountId: string | null, guestPlayerId: string | null) {
      const repo = createTestRepository({ isPublic: true });
      repo.state.groups = repo.state.groups.map((group) => ({
        ...group,
        organizerPermissions: { ...parseGroupOrganizerPermissions(null), members_start_open_play: true },
      }));
      repo.state.players.push({
        id: "p_guest", groupId, name: "Guest Gus", initialRating: 1000, rating: 1000,
        ratedGamesPlayed: 0, active: true, accountId: null,
      });
      setTestDependencies({ repository: repo });
      vi.mocked(actionContext.getActivePlayerAccountId).mockResolvedValue(accountId);
      vi.mocked(getGuestPlayerIdForGroup).mockResolvedValue(guestPlayerId);
      return renderToStaticMarkup(await GroupDashboardPage({ params: Promise.resolve({ groupId }) }));
    }

    it("offers it to a member when the group allows members to start open play", async () => {
      expect(await dashboardFor(memberAccountId, null)).toContain('data-testid="start-open-play-member-button"');
    });

    it("does not offer it to an account off the roster just because the device holds a guest cookie", async () => {
      // The server refuses this account (it is not a member), so the page no longer shows a button that cannot work.
      expect(await dashboardFor(nonMemberAccountId, "p_guest")).not.toContain('data-testid="start-open-play-member-button"');
    });

    it("does not offer it to a guest, who has no account to start it with", async () => {
      expect(await dashboardFor(null, "p_guest")).not.toContain('data-testid="start-open-play-member-button"');
    });
  });
});
