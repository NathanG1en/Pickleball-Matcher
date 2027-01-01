import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import React from "react";
import RecapPage from "@/app/recap/page";
import RecapDesignPreview from "@/app/recap-design-preview/page";
import HomePage from "@/app/(home)/page";
import PlayerProfilePage from "@/app/players/(own)/page";
import PublicPlayerProfilePage from "@/app/players/[username]/page";
import { RecapBook } from "@/components/recap/recap-book";
import { HomeRecapCard } from "@/components/home/home-recap-card";
import { ProfileRecapLinkCard } from "@/components/players/profile-sections";
import { RecapChapterPage } from "@/components/recap/recap-pages";
import {
  evaluatePortalCardPose,
  PORTAL_SLAM_DELAY_MS,
  PORTAL_SLAM_IMPACT_FRAME,
  PORTAL_SLAM_TOTAL_FRAMES,
  portalCourtSmashAnimation,
  portalSlamBurstAnimation,
} from "@/components/recap/portal-slam-animation";
import {
  DEFAULT_UI_PREFERENCES,
  hasSeenRecapYear,
  hasOpenedRecapYear,
  mergeUiPreferences,
  parseUiPreferences,
} from "@/lib/preferences/ui-preferences";
import { shareRecapWrapSlide } from "@/lib/recap/share-card";
import * as actionContext from "@/app/actions/action-context";
import { buildPlayerRecap } from "@/lib/recap/recap-engine";
import { InMemoryRepositories } from "@/test-support/in-memory-repositories";
import { setTestDependencies } from "@/lib/server/dependencies";
import { renderStreamed } from "@/test-support/render-streamed";

class NotFoundError extends Error {}

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
  redirect: vi.fn(),
  notFound: vi.fn(() => {
    throw new NotFoundError("NEXT_HTTP_ERROR_FALLBACK;404");
  }),
}));

vi.mock("@/app/actions/action-context", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/app/actions/action-context")>();
  const getActivePlayerAccountId = vi.fn<typeof actual.getActivePlayerAccountId>();
  return {
    ...actual,
    getActivePlayerAccountId,
    // The home page reads the account in one step; answer it from the same faked sign-in.
    getActivePlayerAccount: vi.fn(async () => {
      const accountId = await getActivePlayerAccountId();
      return accountId ? actual.getActionRepository().getPlayerAccount(accountId) : null;
    }),
    getActiveOrganizerSession: vi.fn().mockResolvedValue(null),
    getCachedPlayerAccount: vi.fn((id: string) => actual.getActionRepository().getPlayerAccount(id)),
    requirePlayer: vi.fn(),
  };
});

const account = (id: string, username: string, name: string) => ({
  id,
  username,
  name,
  isPublic: true,
  passwordHash: "hash",
  skillLevel: "intermediate" as const,
  initialRating: 1000,
  createdAt: new Date(),
});

function seed() {
  setTestDependencies({ repository: new InMemoryRepositories({
      playerAccounts: [
        account("usr_preview", "kitchen_queen", "Robin"),
        account("usr_other", "baseline_bandit", "Taylor"),
        account("usr_partner", "lob_wizard", "Jordan"),
      ],
      synergies: [
        { accountId1: "usr_partner", accountId2: "usr_preview", matchesPlayed: 9, wins: 7, synergyScore: 21, updatedAt: new Date() },
      ],
    }), });
}

describe("Pickleball Recap", () => {
  beforeEach(seed);

  afterEach(() => {
    setTestDependencies(null);
    vi.clearAllMocks();
    vi.unstubAllEnvs();
  });

  it("loads live database data in the design preview in development and returns 404 in production", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.mocked(actionContext.getActivePlayerAccountId).mockResolvedValue("usr_preview");
    await expect(RecapDesignPreview()).rejects.toBeInstanceOf(NotFoundError);

    vi.stubEnv("NODE_ENV", "development");
    vi.mocked(actionContext.getActivePlayerAccountId).mockResolvedValue("usr_preview");
    const liveHtml = renderToStaticMarkup(await RecapDesignPreview());
    expect(liveHtml).toContain("Design preview · @kitchen_queen (live DB)");
    expect(liveHtml).toContain("Robin");

    const sampleHtml = renderToStaticMarkup(
      await RecapDesignPreview({ searchParams: Promise.resolve({ sample: "1" }) }),
    );
    expect(sampleHtml).toContain("Design preview · sample data");
  });

  it("returns 404 when signed out", async () => {
    vi.mocked(actionContext.getActivePlayerAccountId).mockResolvedValue(null);
    await expect(RecapPage()).rejects.toBeInstanceOf(NotFoundError);
  });

  it("renders the recap for any signed-in player", async () => {
    vi.mocked(actionContext.getActivePlayerAccountId).mockResolvedValue("usr_other");
    const html = renderToStaticMarkup(await RecapPage());
    expect(html).toContain("Taylor&#x27;s");
    expect(html).toContain("2026");
  });

  it("renders the book with the cover, year intro and chemistry partner for an allowed player", async () => {
    vi.mocked(actionContext.getActivePlayerAccountId).mockResolvedValue("usr_preview");
    const html = renderToStaticMarkup(await RecapPage());

    expect(html).toContain("Robin&#x27;s");
    expect(html).toContain("2026");
    expect(html).toContain("Ready for 2026 on court");
    expect(html).toContain("Your highest chemistry partner");
    expect(html).toContain("Jordan");
    expect(html).toContain("@lob_wizard");
    expect(html).toContain("+21% Synergy");
    expect(html).toContain("9 matches together");
    expect(html).toContain('data-testid="recap-popup"');
  });

  it("starts on the cover with only the cover readable and renders the story progress bar", () => {
    const emptyRecap = buildPlayerRecap({
      year: 2026,
      playerName: "Robin",
      accountId: "usr_preview",
      matches: [],
      chemistryPartner: null,
    });
    const html = renderToStaticMarkup(
      <RecapBook year={2026} playerName="Robin" recapPages={emptyRecap.pages} />,
    );
    expect(html).toContain('data-testid="recap-progress"');
    expect(html.match(/scaleX\(0\)/g)?.length).toBe(emptyRecap.pages.length + 1);
    expect(html).toMatch(/<section aria-label="Cover" aria-hidden="false"/);
    expect(html).toMatch(/<section aria-label="Page 1" aria-hidden="true" inert=""/);
    expect(html).toContain(">Open<");
    expect(html).toContain('class="sr-only">2026</span>');
    expect(html).toMatch(/aria-label="Cover"[^>]*data-current="true"/);
    expect(html).not.toMatch(/aria-label="Cover"[^>]*data-leaf-hidden="true"/);
    expect(html).toMatch(/aria-label="Page 1"[^>]*data-leaf-hidden="true"/);
    expect(html).toMatch(/aria-label="Page 2"[^>]*data-leaf-hidden="true"/);
    expect(html).not.toMatch(/aria-label="Page 2"[^>]*data-current="true"/);
    expect(html).toContain("No chemistry partner yet");
  });

  it("offers a pause toggle for the auto page turn, starting unpaused", () => {
    const html = renderToStaticMarkup(<RecapBook year={2026} playerName="Robin" recapPages={[]} />);
    expect(html).toMatch(/<button[^>]*aria-pressed="false"[^>]*aria-label="Pause auto page turn"/);
    expect(html).not.toContain("Resume auto page turn");
    expect(html).not.toContain('data-paused="true"');
  });

  it("shows the two-ball rally above the year stats only when there are matches", () => {
    const yearIntro = {
      kind: "year-intro",
      key: "year-intro",
      label: "Your Year",
      headline: "You lived on the court in 2026",
      subtitle: "12 matches across 3 sessions.",
      totalMatches: 12,
      wins: 7,
      losses: 5,
      ties: 0,
      winRatePercent: 58,
      totalSessions: 3,
      ratingDeltaDupr: "+0.020",
      hasMatches: true,
    } as const;
    const withMatches = renderToStaticMarkup(<RecapChapterPage page={yearIntro} pageNumber={1} />);
    expect(withMatches).toContain('data-testid="recap-rally"');
    expect(withMatches).toContain('tabindex="0" role="region" aria-label="Your Year"');
    expect(withMatches.match(/recap-rally-ball-x/g)?.length).toBe(2);
    expect(withMatches).toContain("recap-rally-paddle-left");
    expect(withMatches).toContain("recap-rally-paddle-right");
    expect(withMatches.indexOf("recap-rally")).toBeLessThan(withMatches.indexOf("Matches Played"));
    expect(withMatches).toMatch(/<button[^>]*aria-label="Replay rally"/);
    expect(withMatches).toContain("TAP TO REPLAY");

    const empty = renderToStaticMarkup(
      <RecapChapterPage page={{ ...yearIntro, totalMatches: 0, wins: 0, losses: 0, hasMatches: false }} pageNumber={1} />,
    );
    expect(empty).not.toContain("recap-rally");
    expect(empty).toContain("Court is open");
  });

  it("keeps Partner in Crime focused on the featured teammate", () => {
    const html = renderToStaticMarkup(<RecapChapterPage page={{
      kind: "partner", key: "partner", label: "Partner", headline: "Your partner in crime",
      subtitle: "The teammate you played the most matches with this season.", partnerName: "Esther", partnerUsername: "ezc4",
      avatarColor: null, avatarIcon: null, matchesTogether: 32, winRateTogether: 47, synergyPercent: null,
    }} pageNumber={4} />);
    expect(html).toContain("Esther");
    expect(html).toContain("The teammate you played the most matches with this season.");
    expect(html).toContain("47% Win Rate Together");
    expect(html).toContain("32 matches together");
    expect(html).not.toContain("Highest win rate:");

    const powerCouple = renderToStaticMarkup(<RecapChapterPage page={{
      kind: "power-couple", key: "power-couple", label: "Power Couple",
      headline: "Some partnerships just work.", subtitle: "You and Hayden won 88% of your 8 games together.",
      partnerName: "Hayden", gamesTogether: 8, winRatePercent: 88,
    }} pageNumber={5} />);
    expect(powerCouple).toContain("Hayden");
    expect(powerCouple).toContain("88%");
  });

  it("shows the profile entry point to every signed-in player on their own profile", async () => {
    vi.mocked(actionContext.getActivePlayerAccountId).mockResolvedValue("usr_preview");
    expect(renderToStaticMarkup(await PlayerProfilePage())).toContain('href="/recap"');

    vi.mocked(actionContext.getActivePlayerAccountId).mockResolvedValue("usr_other");
    expect(renderToStaticMarkup(await PlayerProfilePage())).toContain('href="/recap"');
  });

  it("keeps complete personal details and labeled statistics on the closing poster", () => {
    const html = renderToStaticMarkup(<RecapChapterPage page={{
      kind: "wrap", key: "wrap", label: "Wrap", headline: "That's a Wrap",
      playerName: "Alexandria Montgomery-Wellington", year: 2026, archetype: "The Social Butterfly",
      totalMatches: 1234, totalSessions: 32, activeDays: 38,
      bestDuoName: "Christopher de la Cruz-Wellington", bestDuoWinRatePercent: 84,
      ratingHighlight: "+0.420 DUPR this season",
      standoutStat: { label: "Biggest Upset", value: "+0.70 DUPR (11-8)" },
      shareText: "My season",
    }} pageNumber={15} />);
    expect(html).toContain("Alexandria Montgomery-Wellington");
    expect(html).toContain("Christopher de la Cruz-Wellington (84%)");
    expect(html).toContain("+0.420 DUPR this season");
    expect(html).toContain("<dt>Sessions</dt><dd>32 (38 days)</dd>");
    expect(html).toContain("<dt>Best Duo</dt>");
    expect(html).toContain("<dt>Biggest Upset</dt><dd>+0.70 DUPR (11-8)</dd>");
    expect(html).not.toContain("Win Rate");
    expect(html).not.toContain("Top Partner");
    expect(html).not.toContain("truncate");
    expect(html).toContain("Share Recap");
  });

  it("explains what a revenge win is on the Revenge Tour poster", () => {
    const html = renderToStaticMarkup(<RecapChapterPage page={{
      kind: "revenge-tour",
      key: "revenge-tour",
      label: "Revenge Tour",
      headline: "You remembered that loss.",
      subtitle: "After falling to Casey earlier, you flipped the script with a 11-6 win.",
      revengeWinsCount: 10,
      topOpponentName: "Casey",
      rematchScoreLine: "11-6",
    }} pageNumber={6} />);
    expect(html).toContain("10");
    expect(html).toContain("Revenge Wins");
    expect(html).toContain("Rematch wins over opponents who beat you earlier in the season.");
  });

  it("renders page-specific animation hooks for every chapter type", () => {
    const cases: readonly [Parameters<typeof RecapChapterPage>[0]["page"], string][] = [
      [
        {
          kind: "year-intro",
          key: "year-intro",
          label: "Your Year",
          headline: "Year",
          subtitle: "Sub",
          totalMatches: 10,
          wins: 6,
          losses: 4,
          ties: 0,
          winRatePercent: 60,
          totalSessions: 2,
          ratingDeltaDupr: "+0.020",
          hasMatches: true,
        },
        "recap-anim-score-left",
      ],
      [
        {
          kind: "winning-numbers",
          key: "winning-numbers",
          label: "Winning Numbers",
          headline: "Win",
          subtitle: "Sub",
          winRatePercent: 60,
          longestWinStreak: 4,
          streakDateRange: null,
          avgPointDiff: 3,
          mostDominantWin: { scoreLine: "11-2", margin: 9, groupName: "Club", matchupLabel: "vs Sam" },
        },
        "recap-anim-lime-ring",
      ],
      [
        {
          kind: "giant-slayer",
          key: "giant-slayer",
          label: "Giant Slayer",
          headline: "Giant",
          subtitle: "Sub",
          playerDupr: "3.50",
          opponentDupr: "4.20",
          gapDupr: "0.70",
          scoreLine: "11-8",
          margin: 3,
          groupName: "Club",
          playerSquadLabel: "Robin & Jo",
          opponentSquadLabel: "Alex & Sam",
        },
        "recap-anim-drop-tall",
      ],
      [
        {
          kind: "group-identity",
          key: "group-identity",
          label: "Group Identity",
          headline: "Group",
          subtitle: "Sub",
          topGroupName: "Sunday Dinkers",
          topGroupMatches: 12,
          topGroupWinRate: 58,
          groupCount: 2,
          milestone: "Regular",
        },
        "recap-anim-piece-tl",
      ],
      [
        {
          kind: "its-complicated",
          key: "its-complicated",
          label: "It's Complicated",
          headline: "Complicated",
          subtitle: "Sub",
          partnerName: "Taylor",
          gamesTogether: 8,
          winRatePercent: 50,
          sharePercent: 40,
        },
        "recap-anim-tangle-left",
      ],
      [
        {
          kind: "unfinished-business",
          key: "unfinished-business",
          label: "Unfinished Business",
          headline: "Unfinished",
          subtitle: "Sub",
          opponentName: "Morgan",
          attempts: 3,
          closestScoreLine: "9-11",
        },
        "recap-anim-dash-draw",
      ],
      [
        {
          kind: "revenge-tour",
          key: "revenge-tour",
          label: "Revenge Tour",
          headline: "Revenge",
          subtitle: "Sub",
          revengeWinsCount: 2,
          topOpponentName: "Casey",
          rematchScoreLine: "11-6",
        },
        "recap-anim-route-step",
      ],
      [
        {
          kind: "power-couple",
          key: "power-couple",
          label: "Power Couple",
          headline: "Couple",
          subtitle: "Sub",
          partnerName: "Jordan",
          gamesTogether: 9,
          winRatePercent: 78,
        },
        "recap-anim-couple-left",
      ],
      [
        {
          kind: "peoples-champion",
          key: "peoples-champion",
          label: "People's Champion",
          headline: "Champion",
          subtitle: "Sub",
          uniquePartners: 7,
          uniqueOpponents: 11,
          groupCoveragePercent: 85,
        },
        "recap-anim-crown",
      ],
      [
        {
          kind: "chronically-booked",
          key: "chronically-booked",
          label: "Chronically Booked",
          headline: "Booked",
          subtitle: "Sub",
          maxGamesInWeek: 8,
          maxGamesInDay: 4,
          activeDays: 18,
        },
        "recap-anim-cal-dot",
      ],
      [
        {
          kind: "plot-armor",
          key: "plot-armor",
          label: "Plot Armor",
          headline: "Armor",
          subtitle: "Sub",
          closeWins: 5,
          closeWinRatePercent: 71,
          closestVictoryScore: "11-9",
        },
        "recap-anim-shield",
      ],
      [
        {
          kind: "almost-there",
          key: "almost-there",
          label: "Almost There",
          headline: "Almost",
          subtitle: "Sub",
          narrowLosses: 3,
          closestLossScore: "9-11",
          closestLossOpponent: "Riley",
        },
        "recap-anim-almost-marker",
      ],
      [
        {
          kind: "group-menace",
          key: "group-menace",
          label: "Group Menace",
          headline: "Menace",
          subtitle: "Sub",
          uniqueOpponentsDefeated: 12,
          totalWins: 18,
        },
        "recap-anim-menace-tilt",
      ],
      [
        {
          kind: "serial-rematcher",
          key: "serial-rematcher",
          label: "Serial Rematcher",
          headline: "Rematcher",
          subtitle: "Sub",
          opponentName: "Drew",
          matchesCount: 6,
          recordLabel: "4-2",
        },
        "recap-anim-flip-target",
      ],
      [
        {
          kind: "loyalty-award",
          key: "loyalty-award",
          label: "Loyalty Award",
          headline: "Loyalty",
          subtitle: "Sub",
          partnerName: "Jordan",
          sharePercent: 62,
          gamesTogether: 10,
        },
        "recap-anim-loyalty-line",
      ],
      [
        {
          kind: "glow-up",
          key: "glow-up",
          label: "Glow-Up",
          headline: "Glow-Up",
          subtitle: "Sub",
          startDupr: "3.20",
          endDupr: "3.65",
          netDeltaDupr: "+0.45",
          peakDupr: "3.65",
          points: [1000, 1040, 1090],
        },
        "recap-anim-glow-marker",
      ],
      [
        {
          kind: "comeback-arc",
          key: "comeback-arc",
          label: "Comeback Arc",
          headline: "Comeback",
          subtitle: "Sub",
          startDupr: "3.50",
          endDupr: "3.55",
          deltaDupr: "+0.05",
          detailNote: "Note",
          points: [1050, 990, 1060],
        },
        "recap-anim-comeback-recover",
      ],
      [
        {
          kind: "group-celebrity",
          key: "group-celebrity",
          label: "Group Celebrity",
          headline: "Celebrity",
          subtitle: "Sub",
          uniquePartners: 8,
          uniqueOpponents: 10,
          topPersonName: "Alex",
          topPersonMatches: 5,
        },
        "recap-anim-celeb-fan",
      ],
      [
        {
          kind: "dynamic-duo",
          key: "dynamic-duo",
          label: "Dynamic Duo",
          headline: "Duo",
          subtitle: "Sub",
          pairLabel: "Robin & Jordan",
          gamesTogether: 9,
          winRatePercent: 78,
        },
        "recap-anim-duo-arc",
      ],
      [
        {
          kind: "upset-of-the-season",
          key: "upset-of-the-season",
          label: "Upset",
          headline: "Upset",
          subtitle: "Sub",
          winnersLabel: "Robin & Jo",
          opponentsLabel: "Alex & Sam",
          gapDupr: "0.60",
          scoreLine: "11-9",
        },
        "recap-anim-upset-winner",
      ],
      [
        {
          kind: "group-villain",
          key: "group-villain",
          label: "Group Villain",
          headline: "Villain",
          subtitle: "Sub",
          playerName: "Sam",
          uniquePlayersDefeated: 11,
          totalWins: 16,
        },
        "recap-anim-villain-tag",
      ],
      [
        {
          kind: "plot-twist",
          key: "plot-twist",
          label: "Plot Twist",
          headline: "Twist",
          subtitle: "Sub",
          opponentLabel: "Pat & Lee",
          gapDupr: "0.40",
          scoreLine: "9-11",
        },
        "recap-anim-twist-tile",
      ],
      [
        {
          kind: "wrap",
          key: "wrap",
          label: "Wrap",
          headline: "That's a Wrap",
          playerName: "Robin",
          year: 2026,
          archetype: "Strategist",
          totalMatches: 20,
          totalSessions: 6,
          activeDays: 6,
          bestDuoName: "Jordan",
          bestDuoWinRatePercent: 75,
          ratingHighlight: "3.65 DUPR",
          standoutStat: { label: "Best Streak", value: "5 wins in a row" },
          shareText: "My recap",
        },
        "recap-keepsake",
      ],
    ];

    for (const [page, expectedClass] of cases) {
      const html = renderToStaticMarkup(<RecapChapterPage page={page} pageNumber={1} />);
      expect(html).toContain(expectedClass);
    }
  });

  it("renders inline data graphs on stat-driven recap posters", () => {
    const yearIntro = renderToStaticMarkup(
      <RecapChapterPage
        page={{
          kind: "year-intro",
          key: "year-intro",
          label: "Your Year",
          headline: "Year",
          subtitle: "Sub",
          totalMatches: 10,
          wins: 6,
          losses: 4,
          ties: 0,
          winRatePercent: 60,
          totalSessions: 2,
          ratingDeltaDupr: "+0.020",
          hasMatches: true,
        }}
        pageNumber={1}
      />,
    );
    expect(yearIntro).not.toContain('data-testid="recap-split-graph"');

    const nemesis = renderToStaticMarkup(
      <RecapChapterPage
        page={{
          kind: "nemesis",
          key: "nemesis",
          label: "Nemesis",
          headline: "Nemesis",
          subtitle: "Sub",
          opponentName: "Taylor",
          opponentUsername: "baseline_bandit",
          avatarColor: null,
          avatarIcon: null,
          matchesAgainst: 10,
          winsAgainst: 4,
          lossesAgainst: 6,
          recordStatus: "losing",
        }}
        pageNumber={2}
      />,
    );
    expect(nemesis).toContain('data-testid="recap-split-graph"');

    const giantSlayer = renderToStaticMarkup(
      <RecapChapterPage
        page={{
          kind: "giant-slayer",
          key: "giant-slayer",
          label: "Giant Slayer",
          headline: "Giant",
          subtitle: "Sub",
          playerDupr: "3.50",
          opponentDupr: "4.20",
          gapDupr: "0.70",
          scoreLine: "11-8",
          margin: 3,
          groupName: "Club",
          playerSquadLabel: "Robin & Jo",
          opponentSquadLabel: "Alex & Sam",
        }}
        pageNumber={2}
      />,
    );
    expect(giantSlayer).not.toContain('data-testid="recap-compare-graph"');

    const powerCouple = renderToStaticMarkup(
      <RecapChapterPage
        page={{
          kind: "power-couple",
          key: "power-couple",
          label: "Power Couple",
          headline: "Couple",
          subtitle: "Sub",
          partnerName: "Jordan",
          gamesTogether: 9,
          winRatePercent: 78,
        }}
        pageNumber={3}
      />,
    );
    expect(powerCouple).toContain('data-testid="recap-meter-graph"');

    const chronicallyBooked = renderToStaticMarkup(
      <RecapChapterPage
        page={{
          kind: "chronically-booked",
          key: "chronically-booked",
          label: "Chronically Booked",
          headline: "Do you do anything besides play pickleball?",
          subtitle: "Sub",
          maxGamesInWeek: 8,
          maxGamesInDay: 4,
          activeDays: 18,
          calendarYear: 2026,
          dailyCounts: [
            { day: "2026-06-15", count: 2 },
            { day: "2026-07-11", count: 5 },
          ],
        }}
        pageNumber={4}
      />,
    );
    expect(chronicallyBooked).toContain('data-testid="recap-calendar-graph"');
    expect(chronicallyBooked).toContain("2026 Court Calendar");
    expect(chronicallyBooked).toContain('data-testid="recap-calendar-launch-marker"');
    expect(chronicallyBooked).toContain("APP LAUNCH");
    expect(chronicallyBooked).toContain(">OCT<");
    expect(chronicallyBooked).not.toContain(">JAN<");
  });

  it("shares a PNG image of the wrap slide through the native share dialog when supported", async () => {
    const share = vi.fn().mockResolvedValue(undefined);
    const canShare = vi.fn().mockReturnValue(true);
    vi.stubGlobal("navigator", { share, canShare });

    const fakeBlob = new Blob(["png-bytes"], { type: "image/png" });
    const wrapPage = {
      kind: "wrap",
      key: "wrap",
      label: "Wrap",
      headline: "That's a Wrap",
      playerName: "Robin",
      year: 2026,
      archetype: "Strategist",
      totalMatches: 148,
      totalSessions: 32,
      activeDays: 32,
      bestDuoName: "Jordan",
      bestDuoWinRatePercent: 79,
      ratingHighlight: "3.65 DUPR",
      standoutStat: { label: "Biggest Upset", value: "+0.70 DUPR (11-8)" },
      shareText: "148 matches!",
    } as const;

    const result = await shareRecapWrapSlide(wrapPage, () => fakeBlob);
    expect(result).toEqual({ status: "shared" });
    expect(canShare).toHaveBeenCalledOnce();
    expect(share).toHaveBeenCalledOnce();
    const sharePayload = share.mock.calls[0]?.[0] as { files?: File[]; title?: string; text?: string };
    expect(sharePayload.files).toHaveLength(1);
    expect(sharePayload.files?.[0]?.name).toBe("pickleball-recap-2026.png");
    expect(sharePayload.files?.[0]?.type).toBe("image/png");

    vi.unstubAllGlobals();
  });

  it("returns the rendered image preview for the desktop share dialog even when desktop navigator.share exists", async () => {
    const share = vi.fn().mockResolvedValue(undefined);
    const canShare = vi.fn().mockReturnValue(true);
    vi.stubGlobal("navigator", { share, canShare });
    vi.stubGlobal("window", { matchMedia: () => ({ matches: false }) });
    const fakeBlob = new Blob(["png-bytes"], { type: "image/png" });
    const wrapPage = {
      kind: "wrap",
      key: "wrap",
      label: "Wrap",
      headline: "That's a Wrap",
      playerName: "Robin",
      year: 2026,
      archetype: "Strategist",
      totalMatches: 148,
      totalSessions: 32,
      activeDays: 32,
      bestDuoName: "Jordan",
      bestDuoWinRatePercent: 79,
      ratingHighlight: "3.65 DUPR",
      standoutStat: { label: "Biggest Upset", value: "+0.70 DUPR (11-8)" },
      shareText: "148 matches!",
    } as const;

    const result = await shareRecapWrapSlide(wrapPage, () => fakeBlob);
    expect(result).toEqual({ status: "preview", blob: fakeBlob, dataUrl: null, filename: "pickleball-recap-2026.png" });
    expect(share).not.toHaveBeenCalled();

    vi.unstubAllGlobals();
  });

  it("falls back to clipboard when native share is unavailable and no image blob is generated", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal("navigator", { clipboard: { writeText } });

    const wrapPage = {
      kind: "wrap",
      key: "wrap",
      label: "Wrap",
      headline: "That's a Wrap",
      playerName: "Robin",
      year: 2026,
      archetype: "Strategist",
      totalMatches: 148,
      totalSessions: 32,
      activeDays: 32,
      bestDuoName: "Jordan",
      bestDuoWinRatePercent: 79,
      ratingHighlight: "3.65 DUPR",
      standoutStat: { label: "Biggest Upset", value: "+0.70 DUPR (11-8)" },
      shareText: "148 matches!",
    } as const;

    const result = await shareRecapWrapSlide(wrapPage, () => null);
    expect(result).toEqual({ status: "copied" });
    expect(writeText).toHaveBeenCalledWith("148 matches!");

    vi.unstubAllGlobals();
  });

  it("tracks seen recap years in uiPreferences cleanly", () => {
    expect(hasSeenRecapYear(DEFAULT_UI_PREFERENCES, 2026)).toBe(false);
    expect(parseUiPreferences({}).seenRecapYears).toEqual([]);

    const afterSeen = mergeUiPreferences(DEFAULT_UI_PREFERENCES, { markRecapYearSeen: 2026 });
    expect(afterSeen.seenRecapYears).toEqual([2026]);
    expect(hasSeenRecapYear(afterSeen, 2026)).toBe(true);
    expect(hasSeenRecapYear(afterSeen, 2027)).toBe(false);

    const deduped = mergeUiPreferences(afterSeen, { markRecapYearSeen: 2026 });
    expect(deduped.seenRecapYears).toEqual([2026]);
  });

  it("hides the recap mascot only after opening the recap", () => {
    const dismissed = mergeUiPreferences(DEFAULT_UI_PREFERENCES, { markRecapYearSeen: 2026 });
    expect(hasOpenedRecapYear(dismissed, 2026)).toBe(false);
    const opened = mergeUiPreferences(dismissed, { markRecapYearOpened: 2026 });
    expect(hasOpenedRecapYear(opened, 2026)).toBe(true);
    expect(hasOpenedRecapYear(opened, 2027)).toBe(false);
    expect(mergeUiPreferences(opened, { markRecapYearOpened: 2026 })).toEqual(opened);
    expect(hasSeenRecapYear(opened, 2026)).toBe(true);
    for (const Card of [HomeRecapCard, ProfileRecapLinkCard]) {
      expect(renderToStaticMarkup(<Card year={2026} opened={false} />)).toContain('data-relly-pose="peek"');
      const html = renderToStaticMarkup(<Card year={2026} opened />);
      expect(html).not.toContain('data-relly-pose');
      expect(html).toContain("Your 2026 Recap");
    }
  });

  it("keeps the home screen visible for 500ms before slamming in the Lottie recap portal from the top-left, then shows the home recap card afterwards", async () => {
    vi.mocked(actionContext.getActivePlayerAccountId).mockResolvedValue("usr_preview");

    // Unseen: full home page stays visible underneath while the portal waits 500ms to slam in
    const firstLaunchHtml = await renderStreamed(HomePage());
    expect(firstLaunchHtml).toContain('data-portal-home="visible"');
    expect(firstLaunchHtml).toContain('id="home-title"');
    expect(firstLaunchHtml).toContain('data-testid="home-recap-portal"');
    expect(firstLaunchHtml).toContain('data-portal-overlay="waiting"');
    expect(firstLaunchHtml).not.toContain("home-recap-portal-shockwave");
    //Unseen: lime portal card with black CTA button and bouncing pickleball court frame
    expect(firstLaunchHtml).toContain("bg-accent");
    expect(firstLaunchHtml).toContain("Open Your 2026 Recap");
    expect(firstLaunchHtml).toContain("Go to Home");
    expect(firstLaunchHtml).toContain("Robin&#x27;s season is ready.");

    // Mark 2026 recap as seen in repository
    const repo = actionContext.getActionRepository();
    await repo.updatePlayerAccountUiPreferences(
      "usr_preview",
      mergeUiPreferences(DEFAULT_UI_PREFERENCES, { markRecapYearSeen: 2026 }),
    );

    // Subsequent visits: regular home screen with persistent home recap card
    const returnHtml = await renderStreamed(HomePage());
    expect(returnHtml).not.toContain('data-testid="home-recap-portal"');
    expect(returnHtml).toContain('data-testid="home-recap-card"');
    expect(returnHtml).toContain('href="/recap?from=home"');
    expect(returnHtml).toContain("Your 2026 Recap");

    // In development, ?recapPortal=1 replays the portal animation even after being seen
    vi.stubEnv("NODE_ENV", "development");
    const devReplayHtml = await renderStreamed(
      HomePage({ searchParams: Promise.resolve({ recapPortal: "1" }) }),
    );
    expect(devReplayHtml).toContain('data-testid="home-recap-portal"');

    // Any other signed-in player who has not seen the recap yet also gets the portal
    vi.mocked(actionContext.getActivePlayerAccountId).mockResolvedValue("usr_other");
    const otherHtml = await renderStreamed(HomePage());
    expect(otherHtml).toContain('data-testid="home-recap-portal"');
    expect(otherHtml).toContain("Taylor&#x27;s season is ready.");

    // Signed-out visitors see neither the portal nor the home recap card
    vi.mocked(actionContext.getActivePlayerAccountId).mockResolvedValue(null);
    const signedOutHtml = await renderStreamed(HomePage());
    expect(signedOutHtml).not.toContain('data-testid="home-recap-portal"');
    expect(signedOutHtml).not.toContain('data-testid="home-recap-card"');
  });

  it("evaluates the top-left Lottie portal slam trajectory and validates every Lottie shape layer", () => {
    expect(PORTAL_SLAM_DELAY_MS).toBe(500);

    const startPose = evaluatePortalCardPose(0);
    expect(startPose.opacity).toBe(0);
    expect(startPose.transform).toContain("-44vw");
    expect(startPose.transform).toContain("-40vh");
    expect(startPose.transform).toContain("rotate(-14deg)");

    const impactPose = evaluatePortalCardPose(PORTAL_SLAM_IMPACT_FRAME);
    expect(impactPose.opacity).toBe(1);
    expect(impactPose.transform).toContain("12.00px");
    expect(impactPose.transform).toContain("14.00px");
    expect(impactPose.transform).toContain("scale(1.0450, 0.9450)");

    const settledPose = evaluatePortalCardPose(PORTAL_SLAM_TOTAL_FRAMES);
    expect(settledPose).toEqual({
      opacity: 1,
      transform: "translate3d(0px, 0px, 0px) scale(1, 1) rotate(0deg)",
    });

    // Every Lottie layer must be a shape layer (ty=4) with explicit fill + group transform so SVG never defaults to black rectangles
    for (const anim of [portalSlamBurstAnimation, portalCourtSmashAnimation]) {
      expect(anim.layers.length).toBeGreaterThan(0);
      for (const layer of anim.layers) {
        expect(layer.ty).toBe(4);
        for (const group of layer.shapes) {
          expect(group.ty).toBe("gr");
          expect(group.it.some((item: { ty: string }) => item.ty === "fl")).toBe(true);
          expect(group.it[group.it.length - 1]?.ty).toBe("tr");
        }
      }
    }
  });

  it("omits the back link section on /recap when launched from the home screen, and shows Back to profile otherwise", async () => {
    vi.mocked(actionContext.getActivePlayerAccountId).mockResolvedValue("usr_preview");

    const fromHomeHtml = renderToStaticMarkup(
      await RecapPage({ searchParams: Promise.resolve({ from: "home" }) }),
    );
    expect(fromHomeHtml).not.toContain("Back to home");
    expect(fromHomeHtml).not.toContain("Back to profile");

    const defaultHtml = renderToStaticMarkup(await RecapPage());
    expect(defaultHtml).toContain('href="/players"');
    expect(defaultHtml).toContain("Back to profile");
  });

  it("shows the recap entry point on /players/[username] only for the profile owner", async () => {
    vi.mocked(actionContext.getActivePlayerAccountId).mockResolvedValue("usr_preview");
    const ownerHtml = renderToStaticMarkup(
      await PublicPlayerProfilePage({ params: Promise.resolve({ username: "kitchen_queen" }) }),
    );
    expect(ownerHtml).toContain('href="/recap"');
    expect(ownerHtml).toContain("Your 2026 Recap");

    // Another viewer looking at the preview player's profile should not see the recap link
    vi.mocked(actionContext.getActivePlayerAccountId).mockResolvedValue("usr_other");
    const visitorHtml = renderToStaticMarkup(
      await PublicPlayerProfilePage({ params: Promise.resolve({ username: "kitchen_queen" }) }),
    );
    expect(visitorHtml).not.toContain('href="/recap"');
  });
});
