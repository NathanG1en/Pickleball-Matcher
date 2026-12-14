import { notFound } from "next/navigation";
import { getActionRepository, getActivePlayerAccountId } from "@/app/actions/action-context";
import { RecapBook } from "@/components/recap/recap-book";
import { canViewRecap, RECAP_PREVIEW_USERNAMES, RECAP_YEAR } from "@/lib/recap/access";
import { loadPlayerRecap } from "@/lib/recap/recap-data";
import type { RecapPageData } from "@/lib/recap/recap-engine";

export const dynamic = "force-dynamic";

// Fictional fallback deck for `?sample=1` or when no database player is available.
const samplePages: readonly RecapPageData[] = [
  {
    kind: "year-intro", key: "year-intro", label: "Your Year",
    headline: "You lived on the court in 2026", subtitle: "148 matches, 65% wins — you brought serious heat this season.",
    totalMatches: 148, wins: 96, losses: 52, ties: 0, winRatePercent: 65,
    totalSessions: 32, ratingDeltaDupr: "+0.450", hasMatches: true,
  },
  {
    kind: "regular", key: "regular", label: "Regular",
    headline: "You were a regular", subtitle: "July was your biggest month with 26 matches.",
    mostActiveMonthLabel: "July", mostActiveMonthMatches: 26,
    activeWeeks: 28, avgMatchesPerWeek: 5.3, uniquePartners: 18,
    monthlyCounts: [
      { month: "Jan", count: 8, isPeak: false },
      { month: "Feb", count: 10, isPeak: false },
      { month: "Mar", count: 12, isPeak: false },
      { month: "Apr", count: 14, isPeak: false },
      { month: "May", count: 16, isPeak: false },
      { month: "Jun", count: 18, isPeak: false },
      { month: "Jul", count: 26, isPeak: true },
      { month: "Aug", count: 19, isPeak: false },
      { month: "Sep", count: 11, isPeak: false },
      { month: "Oct", count: 8, isPeak: false },
      { month: "Nov", count: 4, isPeak: false },
      { month: "Dec", count: 2, isPeak: false },
    ],
  },
  {
    kind: "personality", key: "personality", label: "Personality", archetype: "The Social Butterfly",
    headline: "Everyone knows your name.",
    description: "Different partners. Familiar faces. You made every session feel like a reunion.",
    traits: ["Connector", "Regular", "Team player"],
  },
  {
    kind: "winning-numbers", key: "winning-numbers", label: "Winning Numbers",
    headline: "The winning numbers", subtitle: "You stacked a 7-game heater and averaged +3.2 points per match.",
    winRatePercent: 65, longestWinStreak: 7, streakDateRange: "Jul 6 – Jul 19", avgPointDiff: 3.2,
    mostDominantWin: { scoreLine: "11-2", margin: 9, groupName: "Sunday Dinkers", matchupLabel: "vs. Taylor & Sam" },
  },
  {
    kind: "partner", key: "partner", label: "Partner", headline: "Your partner in crime",
    subtitle: "The teammate you played the most matches with this season.",
    partnerName: "Jordan", partnerUsername: "lob_wizard", avatarColor: "lime", avatarIcon: null,
    matchesTogether: 24, winRateTogether: 75, synergyPercent: 21,
  },
  {
    kind: "giant-slayer", key: "giant-slayer", label: "Giant Slayer",
    headline: "Giant slayer", subtitle: "You took down a much higher-rated squad in Sunday Dinkers.",
    playerDupr: "3.50", opponentDupr: "4.20", gapDupr: "0.70", scoreLine: "11-8", margin: 3,
    groupName: "Sunday Dinkers", playerSquadLabel: "You & Jordan", opponentSquadLabel: "Alex & Sam",
  },
  {
    kind: "rating-journey", key: "rating-journey", label: "Rating", arcTitle: "Quiet Progress",
    headline: "Quiet Progress", subtitle: "No flash, just steady upward movement every time you stepped on court.",
    startDupr: "3.20", endDupr: "3.65", peakDupr: "3.70", deltaDupr: "+0.45",
    points: [1000, 1010, 1002, 1020, 1030, 1025, 1040],
  },
  {
    kind: "group-identity", key: "group-identity", label: "Group Identity",
    headline: "Your home court", subtitle: "You logged 94 matches in Sunday Dinkers across 2 groups.",
    topGroupName: "Sunday Dinkers", topGroupMatches: 94, topGroupWinRate: 68, groupCount: 2, milestone: "Core Regular",
  },
  {
    kind: "nemesis", key: "nemesis", label: "Nemesis",
    headline: "Your nemesis", subtitle: "Taylor kept you honest every time you met across the net.",
    opponentName: "Taylor", opponentUsername: "baseline_bandit", avatarColor: "rose", avatarIcon: null,
    matchesAgainst: 14, winsAgainst: 5, lossesAgainst: 9, recordStatus: "losing",
  },
  {
    kind: "its-complicated", key: "its-complicated", label: "It's Complicated",
    headline: "It's complicated", subtitle: "You two kept pairing up even when the results were a coin flip.",
    partnerName: "Casey", gamesTogether: 18, winRatePercent: 50, sharePercent: 34,
  },
  {
    kind: "unfinished-business", key: "unfinished-business", label: "Unfinished Business",
    headline: "Unfinished business", subtitle: "Next season is yours — you came within two points last time.",
    opponentName: "Morgan", attempts: 4, closestScoreLine: "9-11",
  },
  {
    kind: "revenge-tour", key: "revenge-tour", label: "Revenge Tour",
    headline: "The revenge tour", subtitle: "You flipped the script on 3 rivals who beat you earlier in the year.",
    revengeWinsCount: 3, topOpponentName: "Casey", rematchScoreLine: "11-6",
  },
  {
    kind: "power-couple", key: "power-couple", label: "Power Couple",
    headline: "Some partnerships just work.", subtitle: "You and Hayden won 88% of your 8 games together.",
    partnerName: "Hayden", gamesTogether: 8, winRatePercent: 88,
  },
  {
    kind: "peoples-champion", key: "peoples-champion", label: "People's Champion",
    headline: "The people's champion", subtitle: "You shared the court with nearly everyone in the group.",
    uniquePartners: 14, uniqueOpponents: 19, groupCoveragePercent: 86,
  },
  {
    kind: "chronically-booked", key: "chronically-booked", label: "Chronically Booked",
    headline: "Do you do anything besides play pickleball?", subtitle: "You peaked at 11 games in a single week and 6 in one day.",
    maxGamesInWeek: 11, maxGamesInDay: 6, activeDays: 38, calendarYear: 2026,
    dailyCounts: [
      { day: "2026-01-10", count: 2 }, { day: "2026-01-17", count: 3 }, { day: "2026-01-24", count: 1 },
      { day: "2026-02-07", count: 2 }, { day: "2026-02-14", count: 4 }, { day: "2026-02-21", count: 2 },
      { day: "2026-03-07", count: 3 }, { day: "2026-03-14", count: 2 }, { day: "2026-03-21", count: 5 }, { day: "2026-03-28", count: 2 },
      { day: "2026-04-04", count: 3 }, { day: "2026-04-11", count: 4 }, { day: "2026-04-18", count: 2 }, { day: "2026-04-25", count: 3 },
      { day: "2026-05-02", count: 2 }, { day: "2026-05-09", count: 4 }, { day: "2026-05-16", count: 3 }, { day: "2026-05-23", count: 5 }, { day: "2026-05-30", count: 2 },
      { day: "2026-06-06", count: 3 }, { day: "2026-06-13", count: 4 }, { day: "2026-06-20", count: 2 }, { day: "2026-06-27", count: 4 },
      { day: "2026-07-04", count: 4 }, { day: "2026-07-08", count: 3 }, { day: "2026-07-11", count: 6 }, { day: "2026-07-15", count: 2 }, { day: "2026-07-18", count: 5 }, { day: "2026-07-25", count: 3 },
      { day: "2026-08-01", count: 4 }, { day: "2026-08-08", count: 3 }, { day: "2026-08-15", count: 5 }, { day: "2026-08-22", count: 2 },
      { day: "2026-09-05", count: 3 }, { day: "2026-09-19", count: 2 },
      { day: "2026-10-03", count: 4 }, { day: "2026-10-17", count: 2 },
      { day: "2026-11-07", count: 3 },
    ],
  },
  {
    kind: "plot-armor", key: "plot-armor", label: "Plot Armor",
    headline: "Main character plot armor", subtitle: "When games came down to two points, you found a way.",
    closeWins: 9, closeWinRatePercent: 75, closestVictoryScore: "12-10",
  },
  {
    kind: "almost-there", key: "almost-there", label: "Almost There",
    headline: "So close", subtitle: "A couple of bounces away from an even bigger win total.",
    narrowLosses: 5, closestLossScore: "9-11", closestLossOpponent: "Riley",
  },
  {
    kind: "group-menace", key: "group-menace", label: "Group Menace",
    headline: "Certified group menace", subtitle: "Nobody in the roster was safe from your third-shot drop.",
    uniqueOpponentsDefeated: 17, totalWins: 96,
  },
  {
    kind: "serial-rematcher", key: "serial-rematcher", label: "Serial Rematcher",
    headline: "Run it back", subtitle: "You and Drew could not stay off the same court.",
    opponentName: "Drew", matchesCount: 12, recordLabel: "7-5",
  },
  {
    kind: "loyalty-award", key: "loyalty-award", label: "Loyalty Award",
    headline: "The loyalty award", subtitle: "Jordan was by your side for over half the season.",
    partnerName: "Jordan", sharePercent: 58, gamesTogether: 24,
  },
  {
    kind: "glow-up", key: "glow-up", label: "Glow-Up",
    headline: "The glow-up", subtitle: "Your rating climbed steadily from spring through fall.",
    startDupr: "3.20", endDupr: "3.65", netDeltaDupr: "+0.45", peakDupr: "3.70",
    points: [1000, 1015, 1028, 1045, 1068, 1090],
  },
  {
    kind: "comeback-arc", key: "comeback-arc", label: "Comeback Arc",
    headline: "The comeback arc", subtitle: "You weathered a mid-season dip and finished stronger than you started.",
    startDupr: "3.50", endDupr: "3.58", deltaDupr: "+0.08", detailNote: "Bounced back +0.24 from your trough.",
    points: [1050, 1020, 990, 1010, 1040, 1068],
  },
  {
    kind: "group-celebrity", key: "group-celebrity", label: "Group Celebrity",
    headline: "Group celebrity", subtitle: "You rotated through more matchups than anyone else.",
    uniquePartners: 14, uniqueOpponents: 19, topPersonName: "Alex", topPersonMatches: 16,
  },
  {
    kind: "dynamic-duo", key: "dynamic-duo", label: "Dynamic Duo",
    headline: "Dynamic duo", subtitle: "The pairing nobody wanted to see across the net in Sunday Dinkers.",
    pairLabel: "Robin & Jordan", gamesTogether: 24, winRatePercent: 79,
  },
  {
    kind: "upset-of-the-season", key: "upset-of-the-season", label: "Upset of the Season",
    headline: "Upset of the season", subtitle: "The biggest rating shock in your group all year.",
    winnersLabel: "Robin & Jo", opponentsLabel: "Alex & Sam", gapDupr: "0.70", scoreLine: "11-9",
  },
  {
    kind: "group-villain", key: "group-villain", label: "Group Villain",
    headline: "The group villain", subtitle: "Sam racked up wins against nearly the entire roster.",
    playerName: "Sam", uniquePlayersDefeated: 18, totalWins: 42,
  },
  {
    kind: "plot-twist", key: "plot-twist", label: "Plot Twist",
    headline: "Plot twist", subtitle: "Even the heavy favorites drop one now and then.",
    opponentLabel: "Pat & Lee", gapDupr: "0.45", scoreLine: "9-11",
  },
  {
    kind: "wrap", key: "wrap", label: "Wrap", headline: "That's a wrap", playerName: "Robin", year: 2026,
    archetype: "The Social Butterfly", totalMatches: 148, winRatePercent: 65,
    topPartnerName: "Jordan", ratingHighlight: "3.65 DUPR",
    shareText: "Sample recap: Robin played 148 matches in 2026, with a 65% win rate.",
  },
];

interface RecapDesignPreviewProps {
  readonly searchParams?: Promise<{ readonly username?: string; readonly sample?: string }>;
}

export default async function RecapDesignPreview({ searchParams }: RecapDesignPreviewProps = {}) {
  const isDev = process.env.NODE_ENV === "development";
  const resolvedParams = searchParams ? await searchParams : {};
  const repository = getActionRepository();
  const activeAccountId = await getActivePlayerAccountId();
  const signedInAccount = activeAccountId ? await repository.getPlayerAccount(activeAccountId) : null;

  if (!isDev || (!signedInAccount || !canViewRecap(signedInAccount.username))) {
    notFound();
  }

  if (resolvedParams.sample === "1") {
    return (
      <main className="p-4 pb-8">
        <p className="recap-reader-width mx-auto mb-3 text-xs">Design preview · sample data</p>
        <RecapBook year={RECAP_YEAR} playerName="Robin" recapPages={samplePages} />
      </main>
    );
  }

  let targetAccount = signedInAccount;

  if (isDev && resolvedParams.username) {
    const requested = await repository.getPlayerAccountByUsername(resolvedParams.username.trim().toLowerCase());
    if (requested) targetAccount = requested;
  }

  if (!targetAccount && isDev) {
    for (const username of RECAP_PREVIEW_USERNAMES) {
      const candidate = await repository.getPlayerAccountByUsername(username);
      if (candidate) {
        targetAccount = candidate;
        break;
      }
    }
    if (!targetAccount) {
      const listed = await repository.listPlayerAccounts(undefined, 1);
      targetAccount = listed[0] ?? null;
    }
  }

  if (targetAccount) {
    const recap = await loadPlayerRecap(repository, targetAccount, RECAP_YEAR);
    return (
      <main className="p-4 pb-8">
        <p className="recap-reader-width mx-auto mb-3 text-xs">
          Design preview · @{targetAccount.username} (live DB)
        </p>
        <RecapBook year={recap.year} playerName={recap.playerName} recapPages={recap.pages} />
      </main>
    );
  }

  return (
    <main className="p-4 pb-8">
      <p className="recap-reader-width mx-auto mb-3 text-xs">Design preview · sample data</p>
      <RecapBook year={RECAP_YEAR} playerName="Robin" recapPages={samplePages} />
    </main>
  );
}
