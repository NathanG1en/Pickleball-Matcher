import { ELO_PER_DUPR, formatDupr, formatDuprDelta } from "@/lib/domain/rating-display";
import type { GroupRecapMatch, PlayerRecapMatch, PlayerRecapParticipant } from "@/lib/domain/types";
import type { RecapChemistryPartner } from "./recap-data";

export type RatingArcTitle =
  | "The Glow-Up"
  | "Quiet Progress"
  | "Steady as Ever"
  | "The Plot Twist"
  | "The Comeback Arc"
  | "The Rollercoaster";

export type RecapCategory = "personal" | "competitive" | "social" | "humorous" | "group";

export type RecapPageData =
  | {
      readonly kind: "year-intro";
      readonly key: "year-intro";
      readonly label: string;
      readonly headline: string;
      readonly subtitle: string;
      readonly totalMatches: number;
      readonly wins: number;
      readonly losses: number;
      readonly ties: number;
      readonly winRatePercent: number;
      readonly totalSessions: number;
      readonly ratingDeltaDupr: string | null;
      readonly hasMatches: boolean;
    }
  | {
      readonly kind: "regular";
      readonly key: "regular";
      readonly label: string;
      readonly headline: string;
      readonly subtitle: string;
      readonly mostActiveMonthLabel: string;
      readonly mostActiveMonthMatches: number;
      readonly activeWeeks: number;
      readonly avgMatchesPerWeek: number;
      readonly uniquePartners: number;
      readonly monthlyCounts: readonly { readonly month: string; readonly count: number; readonly isPeak: boolean }[];
    }
  | {
      readonly kind: "personality";
      readonly key: "personality";
      readonly label: string;
      readonly archetype: string;
      readonly headline: string;
      readonly description: string;
      readonly traits: readonly string[];
    }
  | {
      readonly kind: "winning-numbers";
      readonly key: "winning-numbers";
      readonly label: string;
      readonly headline: string;
      readonly subtitle: string;
      readonly winRatePercent: number;
      readonly longestWinStreak: number;
      readonly streakDateRange: string | null;
      readonly avgPointDiff: number;
      readonly mostDominantWin: {
        readonly scoreLine: string;
        readonly margin: number;
        readonly groupName: string;
        readonly matchupLabel: string;
      } | null;
    }
  | {
      readonly kind: "partner";
      readonly key: "partner";
      readonly label: string;
      readonly headline: string;
      readonly subtitle: string;
      readonly partnerName: string;
      readonly partnerUsername: string | null;
      readonly avatarColor: string | null;
      readonly avatarIcon: string | null;
      readonly matchesTogether: number;
      readonly winRateTogether: number | null;
      readonly synergyPercent: number | null;
    }
  | {
      readonly kind: "giant-slayer";
      readonly key: "giant-slayer";
      readonly label: string;
      readonly headline: string;
      readonly subtitle: string;
      readonly playerDupr: string;
      readonly opponentDupr: string;
      readonly gapDupr: string;
      readonly scoreLine: string;
      readonly margin: number;
      readonly groupName: string;
      readonly playerSquadLabel: string;
      readonly opponentSquadLabel: string;
    }
  | {
      readonly kind: "rating-journey";
      readonly key: "rating-journey";
      readonly label: string;
      readonly arcTitle: RatingArcTitle;
      readonly headline: string;
      readonly subtitle: string;
      readonly startDupr: string;
      readonly endDupr: string;
      readonly peakDupr: string;
      readonly deltaDupr: string;
      readonly points: readonly number[];
    }
  | {
      readonly kind: "group-identity";
      readonly key: "group-identity";
      readonly label: string;
      readonly headline: string;
      readonly subtitle: string;
      readonly topGroupName: string;
      readonly topGroupMatches: number;
      readonly topGroupWinRate: number;
      readonly groupCount: number;
      readonly milestone: string;
    }
  | {
      readonly kind: "nemesis";
      readonly key: "nemesis";
      readonly label: string;
      readonly headline: string;
      readonly subtitle: string;
      readonly opponentName: string;
      readonly opponentUsername: string | null;
      readonly avatarColor: string | null;
      readonly avatarIcon: string | null;
      readonly matchesAgainst: number;
      readonly winsAgainst: number;
      readonly lossesAgainst: number;
      readonly recordStatus: "winning" | "losing" | "even";
    }
  | {
      readonly kind: "its-complicated";
      readonly key: "its-complicated";
      readonly label: string;
      readonly headline: string;
      readonly subtitle: string;
      readonly partnerName: string;
      readonly gamesTogether: number;
      readonly winRatePercent: number;
      readonly sharePercent: number;
    }
  | {
      readonly kind: "unfinished-business";
      readonly key: "unfinished-business";
      readonly label: string;
      readonly headline: string;
      readonly subtitle: string;
      readonly opponentName: string;
      readonly attempts: number;
      readonly closestScoreLine: string;
    }
  | {
      readonly kind: "revenge-tour";
      readonly key: "revenge-tour";
      readonly label: string;
      readonly headline: string;
      readonly subtitle: string;
      readonly revengeWinsCount: number;
      readonly topOpponentName: string;
      readonly rematchScoreLine: string;
    }
  | {
      readonly kind: "power-couple";
      readonly key: "power-couple";
      readonly label: string;
      readonly headline: string;
      readonly subtitle: string;
      readonly partnerName: string;
      readonly gamesTogether: number;
      readonly winRatePercent: number;
    }
  | {
      readonly kind: "peoples-champion";
      readonly key: "peoples-champion";
      readonly label: string;
      readonly headline: string;
      readonly subtitle: string;
      readonly uniquePartners: number;
      readonly uniqueOpponents: number;
      readonly groupCoveragePercent: number;
    }
  | {
      readonly kind: "chronically-booked";
      readonly key: "chronically-booked";
      readonly label: string;
      readonly headline: string;
      readonly subtitle: string;
      readonly maxGamesInWeek: number;
      readonly maxGamesInDay: number;
      readonly activeDays: number;
      readonly calendarYear?: number;
      readonly dailyCounts?: readonly { readonly day: string; readonly count: number }[];
    }
  | {
      readonly kind: "plot-armor";
      readonly key: "plot-armor";
      readonly label: string;
      readonly headline: string;
      readonly subtitle: string;
      readonly closeWins: number;
      readonly closeWinRatePercent: number;
      readonly closestVictoryScore: string;
    }
  | {
      readonly kind: "almost-there";
      readonly key: "almost-there";
      readonly label: string;
      readonly headline: string;
      readonly subtitle: string;
      readonly narrowLosses: number;
      readonly closestLossScore: string;
      readonly closestLossOpponent: string;
    }
  | {
      readonly kind: "group-menace";
      readonly key: "group-menace";
      readonly label: string;
      readonly headline: string;
      readonly subtitle: string;
      readonly uniqueOpponentsDefeated: number;
      readonly totalWins: number;
    }
  | {
      readonly kind: "serial-rematcher";
      readonly key: "serial-rematcher";
      readonly label: string;
      readonly headline: string;
      readonly subtitle: string;
      readonly opponentName: string;
      readonly matchesCount: number;
      readonly recordLabel: string;
    }
  | {
      readonly kind: "loyalty-award";
      readonly key: "loyalty-award";
      readonly label: string;
      readonly headline: string;
      readonly subtitle: string;
      readonly partnerName: string;
      readonly sharePercent: number;
      readonly gamesTogether: number;
    }
  | {
      readonly kind: "glow-up";
      readonly key: "glow-up";
      readonly label: string;
      readonly headline: string;
      readonly subtitle: string;
      readonly startDupr: string;
      readonly endDupr: string;
      readonly netDeltaDupr: string;
      readonly peakDupr: string;
      readonly points: readonly number[];
    }
  | {
      readonly kind: "comeback-arc";
      readonly key: "comeback-arc";
      readonly label: string;
      readonly headline: string;
      readonly subtitle: string;
      readonly startDupr: string;
      readonly endDupr: string;
      readonly deltaDupr: string;
      readonly detailNote: string;
      readonly points: readonly number[];
    }
  | {
      readonly kind: "group-celebrity";
      readonly key: "group-celebrity";
      readonly label: string;
      readonly headline: string;
      readonly subtitle: string;
      readonly uniquePartners: number;
      readonly uniqueOpponents: number;
      readonly topPersonName: string;
      readonly topPersonMatches: number;
    }
  | {
      readonly kind: "dynamic-duo";
      readonly key: "dynamic-duo";
      readonly label: string;
      readonly headline: string;
      readonly subtitle: string;
      readonly pairLabel: string;
      readonly gamesTogether: number;
      readonly winRatePercent: number;
    }
  | {
      readonly kind: "upset-of-the-season";
      readonly key: "upset-of-the-season";
      readonly label: string;
      readonly headline: string;
      readonly subtitle: string;
      readonly winnersLabel: string;
      readonly opponentsLabel: string;
      readonly gapDupr: string;
      readonly scoreLine: string;
    }
  | {
      readonly kind: "group-villain";
      readonly key: "group-villain";
      readonly label: string;
      readonly headline: string;
      readonly subtitle: string;
      readonly playerName: string;
      readonly uniquePlayersDefeated: number;
      readonly totalWins: number;
    }
  | {
      readonly kind: "plot-twist";
      readonly key: "plot-twist";
      readonly label: string;
      readonly headline: string;
      readonly subtitle: string;
      readonly opponentLabel: string;
      readonly gapDupr: string;
      readonly scoreLine: string;
    }
  | {
      readonly kind: "wrap";
      readonly key: "wrap";
      readonly label: string;
      readonly headline: string;
      readonly playerName: string;
      readonly year: number;
      readonly archetype: string | null;
      readonly totalMatches: number;
      readonly totalSessions: number;
      readonly activeDays: number;
      readonly bestDuoName: string | null;
      readonly bestDuoWinRatePercent: number | null;
      readonly ratingHighlight: string | null;
      readonly standoutStat: { readonly label: string; readonly value: string } | null;
      readonly shareText: string;
    };

export interface PlayerRecapData {
  readonly year: number;
  readonly playerName: string;
  readonly totalMatches: number;
  readonly pages: readonly RecapPageData[];
}

export interface BuildPlayerRecapInput {
  readonly year: number;
  readonly playerName: string;
  readonly accountId: string;
  readonly matches: readonly PlayerRecapMatch[];
  readonly chemistryPartner: RecapChemistryPartner | null;
  readonly groupMatches?: readonly GroupRecapMatch[];
  readonly groupMemberCount?: number;
}

const MONTH_LABELS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"] as const;
const FULL_MONTH_LABELS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
] as const;

const MAX_MIDDLE_PAGES = 12;
const CLOSE_GAME_MARGIN = 2; // Standard pickleball win-by-2 margin
const MIN_MATCHES_FOR_REGULAR = 3;
const MIN_MATCHES_FOR_WINNING_NUMBERS = 3;
const MIN_MATCHES_FOR_PARTNER = 1;
const MIN_MATCHES_FOR_POWER_COUPLE = 5;
const MIN_MATCHES_FOR_PARTNER_AWARDS = 4;
const MIN_MATCHES_FOR_NEMESIS = 3;
const MIN_MATCHES_FOR_UNFINISHED = 2;
const MIN_MATCHES_FOR_SERIAL_REMATCH = 4;
const MIN_UPSET_GAP_ELO = 20; // 0.05 DUPR
const MIN_GROUP_UPSET_GAP_ELO = 30; // 0.075 DUPR
const MIN_PLOT_TWIST_GAP_ELO = 25; // ~0.06 DUPR
const MIN_RATED_MATCHES_FOR_JOURNEY = 2;
const MIN_MATCHES_FOR_GROUP_IDENTITY = 3;
const MIN_MATCHES_FOR_GROUP_WIDE = 5;

function participantKey(p: PlayerRecapParticipant): string {
  return p.accountId ? `acct:${p.accountId}` : `player:${p.playerId}`;
}

function getIsoWeekKey(date: Date): string {
  const utc = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const day = utc.getUTCDay() || 7;
  utc.setUTCDate(utc.getUTCDate() + 4 - day);
  const yearStart = new Date(Date.UTC(utc.getUTCFullYear(), 0, 1));
  const week = Math.ceil(((utc.getTime() - yearStart.getTime()) / 86_400_000 + 1) / 7);
  return `${utc.getUTCFullYear()}-W${week}`;
}

function getUtcDayKey(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function formatShortDate(date: Date): string {
  return `${MONTH_LABELS[date.getUTCMonth()]} ${date.getUTCDate()}`;
}

function formatStreakDateRange(start: Date | null, end: Date | null): string | null {
  if (!start || !end) return null;
  const startLabel = formatShortDate(start);
  const endLabel = formatShortDate(end);
  return startLabel === endLabel ? startLabel : `${startLabel} – ${endLabel}`;
}

function formatSquadLabel(names: readonly string[], fallback: string): string {
  return names.length > 0 ? names.join(" & ") : fallback;
}

function getMatchOutcome(match: PlayerRecapMatch): {
  outcome: "win" | "loss" | "tie";
  playerScore: number;
  opponentScore: number;
  diff: number;
} {
  const playerScore = match.playerTeam === 1 ? match.team1Score : match.team2Score;
  const opponentScore = match.playerTeam === 1 ? match.team2Score : match.team1Score;
  const diff = playerScore - opponentScore;
  if (diff > 0) return { outcome: "win", playerScore, opponentScore, diff };
  if (diff < 0) return { outcome: "loss", playerScore, opponentScore, diff };
  return { outcome: "tie", playerScore, opponentScore, diff: 0 };
}

export function classifyRatingArc(
  startElo: number,
  endElo: number,
  peakElo: number,
  troughElo: number,
): { arcTitle: RatingArcTitle; headline: string; subtitle: string } {
  const netElo = endElo - startElo;
  const rangeElo = peakElo - troughElo;

  if ((rangeElo >= 100 && Math.abs(netElo) < 60) || rangeElo >= 140) {
    return {
      arcTitle: "The Rollercoaster",
      headline: "The Rollercoaster",
      subtitle: "Big swings, bold rallies, and zero boring sessions all season long.",
    };
  }
  if (netElo >= 60) {
    return {
      arcTitle: "The Glow-Up",
      headline: "The Glow-Up",
      subtitle: "Your rating climbed all season — every rep on court added up.",
    };
  }
  if (netElo >= 12) {
    return {
      arcTitle: "Quiet Progress",
      headline: "Quiet Progress",
      subtitle: "No flash, just steady upward movement every time you stepped on court.",
    };
  }
  if (netElo > -12) {
    return {
      arcTitle: "Steady as Ever",
      headline: "Steady as Ever",
      subtitle: "Rock-solid consistency. You held your line against every matchup.",
    };
  }
  if (netElo >= -60) {
    return {
      arcTitle: "The Plot Twist",
      headline: "The Plot Twist",
      subtitle: "You tested yourself against tough competition and kept the games sharp.",
    };
  }
  return {
    arcTitle: "The Comeback Arc",
    headline: "The Comeback Arc",
    subtitle: "You played up against tough squads and laid the groundwork for next season's surge.",
  };
}

interface PersonAggregate {
  readonly key: string;
  readonly name: string;
  readonly username: string | null;
  readonly avatarColor: string | null;
  readonly avatarIcon: string | null;
  matches: number;
  wins: number;
  losses: number;
  ties: number;
  lostFirst: boolean;
  revengeWin: { scoreLine: string; margin: number; gapElo: number } | null;
  closestLossScore: string | null;
  closestLossMargin: number;
}

interface CandidatePage {
  readonly priority: number;
  readonly required?: boolean;
  readonly category: RecapCategory;
  readonly conflictGroups?: readonly string[];
  readonly partnerKey?: string;
  readonly opponentKey?: string;
  readonly page: RecapPageData;
}

export function buildPlayerRecap(input: BuildPlayerRecapInput): PlayerRecapData {
  const { year, playerName, accountId, chemistryPartner, groupMatches = [], groupMemberCount = 0 } = input;
  const matches = [...input.matches].sort(
    (a, b) => a.completedAt.getTime() - b.completedAt.getTime() || a.matchId.localeCompare(b.matchId),
  );

  const totalMatches = matches.length;
  let wins = 0;
  let losses = 0;
  let ties = 0;
  let totalDiff = 0;
  let currentWinStreak = 0;
  let currentStreakStart: Date | null = null;
  let longestWinStreak = 0;
  let longestStreakStart: Date | null = null;
  let longestStreakEnd: Date | null = null;
  let mostDominantWin: {
    scoreLine: string;
    margin: number;
    groupName: string;
    matchupLabel: string;
  } | null = null;

  let closeMatchesCount = 0;
  let closeWinsCount = 0;
  let closestVictory: { scoreLine: string; margin: number } | null = null;
  let narrowLossesCount = 0;
  let closestLoss: { scoreLine: string; margin: number; opponentLabel: string } | null = null;

  const sessionIds = new Set<string>();
  const activeWeekCounts = new Map<string, number>();
  const activeDayCounts = new Map<string, number>();
  const monthBuckets = Array.from({ length: 12 }, () => 0);

  const partners = new Map<string, PersonAggregate>();
  const opponents = new Map<string, PersonAggregate>();
  const defeatedOpponentKeys = new Set<string>();
  const groups = new Map<string, { groupId: string; groupName: string; matches: number; wins: number; losses: number }>();

  const ratedElos: number[] = [];
  let firstRatedBefore: number | null = null;
  let lastRatedAfter: number | null = null;
  let maxDeclineElo = 0;

  let biggestUpset: {
    playerAvgElo: number;
    opponentAvgElo: number;
    gapElo: number;
    scoreLine: string;
    margin: number;
    groupName: string;
    playerSquadLabel: string;
    opponentSquadLabel: string;
  } | null = null;

  let biggestPlotTwist: {
    gapElo: number;
    scoreLine: string;
    opponentLabel: string;
  } | null = null;

  for (const match of matches) {
    sessionIds.add(match.sessionId);
    const weekKey = getIsoWeekKey(match.completedAt);
    activeWeekCounts.set(weekKey, (activeWeekCounts.get(weekKey) ?? 0) + 1);
    const dayKey = getUtcDayKey(match.completedAt);
    activeDayCounts.set(dayKey, (activeDayCounts.get(dayKey) ?? 0) + 1);
    monthBuckets[match.completedAt.getUTCMonth()] += 1;

    const { outcome, playerScore, opponentScore, diff } = getMatchOutcome(match);
    totalDiff += diff;
    const absMargin = Math.abs(diff);

    const teammates = match.participants.filter(
      (p) => p.team === match.playerTeam && p.accountId !== accountId,
    );
    const foes = match.participants.filter((p) => p.team !== match.playerTeam);
    const scoreLine = `${playerScore}–${opponentScore}`;

    if (absMargin > 0 && absMargin <= CLOSE_GAME_MARGIN) {
      closeMatchesCount += 1;
      if (outcome === "win") {
        closeWinsCount += 1;
        if (!closestVictory || absMargin < closestVictory.margin) {
          closestVictory = { scoreLine, margin: absMargin };
        }
      } else if (outcome === "loss") {
        narrowLossesCount += 1;
        if (!closestLoss || absMargin < closestLoss.margin) {
          closestLoss = {
            scoreLine,
            margin: absMargin,
            opponentLabel: formatSquadLabel(foes.map((f) => f.name), "Opponents"),
          };
        }
      }
    }

    if (outcome === "win") {
      wins += 1;
      if (currentWinStreak === 0) currentStreakStart = match.completedAt;
      currentWinStreak += 1;
      if (currentWinStreak > longestWinStreak) {
        longestWinStreak = currentWinStreak;
        longestStreakStart = currentStreakStart;
        longestStreakEnd = match.completedAt;
      }
      if (!mostDominantWin || diff > mostDominantWin.margin) {
        const mateNames = teammates.map((t) => t.name);
        const foeNames = foes.map((f) => f.name);
        const withPart = mateNames.length > 0 ? `w/ ${mateNames.join(" & ")} ` : "";
        const vsPart = foeNames.length > 0 ? `vs. ${foeNames.join(" & ")}` : "";
        mostDominantWin = {
          scoreLine,
          margin: diff,
          groupName: match.groupName,
          matchupLabel: `${withPart}${vsPart}`.trim() || match.groupName,
        };
      }
    } else {
      currentWinStreak = 0;
      currentStreakStart = null;
      if (outcome === "loss") losses += 1;
      else ties += 1;
    }

    const groupEntry = groups.get(match.groupId) ?? {
      groupId: match.groupId,
      groupName: match.groupName,
      matches: 0,
      wins: 0,
      losses: 0,
    };
    groupEntry.matches += 1;
    if (outcome === "win") groupEntry.wins += 1;
    else if (outcome === "loss") groupEntry.losses += 1;
    groups.set(match.groupId, groupEntry);

    if (match.rated && match.ratingBefore !== null && match.ratingAfter !== null) {
      if (firstRatedBefore === null) {
        firstRatedBefore = match.ratingBefore;
        ratedElos.push(match.ratingBefore);
      }
      ratedElos.push(match.ratingAfter);
      lastRatedAfter = match.ratingAfter;
      if (match.ratingBefore - match.ratingAfter > maxDeclineElo) {
        maxDeclineElo = match.ratingBefore - match.ratingAfter;
      }
    }

    // Ratings for upset / plot twist
    const myTeamRatings = match.participants
      .filter((p) => p.team === match.playerTeam && p.ratingBefore !== null)
      .map((p) => p.ratingBefore as number);
    const oppTeamRatings = foes
      .filter((p) => p.ratingBefore !== null)
      .map((p) => p.ratingBefore as number);
    const hasBothTeamRatings = match.rated && myTeamRatings.length > 0 && oppTeamRatings.length > 0;
    const playerAvgElo = hasBothTeamRatings
      ? myTeamRatings.reduce((a, b) => a + b, 0) / myTeamRatings.length
      : null;
    const opponentAvgElo = hasBothTeamRatings
      ? oppTeamRatings.reduce((a, b) => a + b, 0) / oppTeamRatings.length
      : null;

    if (outcome === "win" && playerAvgElo !== null && opponentAvgElo !== null) {
      const gapElo = opponentAvgElo - playerAvgElo;
      if (gapElo >= MIN_UPSET_GAP_ELO && (!biggestUpset || gapElo > biggestUpset.gapElo)) {
        biggestUpset = {
          playerAvgElo,
          opponentAvgElo,
          gapElo,
          scoreLine,
          margin: diff,
          groupName: match.groupName,
          playerSquadLabel: formatSquadLabel(["You", ...teammates.map((t) => t.name)], "You"),
          opponentSquadLabel: formatSquadLabel(foes.map((f) => f.name), "Opponents"),
        };
      }
    } else if (outcome === "loss" && playerAvgElo !== null && opponentAvgElo !== null) {
      const favoriteGapElo = playerAvgElo - opponentAvgElo;
      if (favoriteGapElo >= MIN_PLOT_TWIST_GAP_ELO && (!biggestPlotTwist || favoriteGapElo > biggestPlotTwist.gapElo)) {
        biggestPlotTwist = {
          gapElo: favoriteGapElo,
          scoreLine,
          opponentLabel: formatSquadLabel(foes.map((f) => f.name), "Opponents"),
        };
      }
    }

    for (const mate of teammates) {
      const key = participantKey(mate);
      const agg = partners.get(key) ?? {
        key,
        name: mate.name,
        username: mate.username,
        avatarColor: mate.avatarColor,
        avatarIcon: mate.avatarIcon,
        matches: 0,
        wins: 0,
        losses: 0,
        ties: 0,
        lostFirst: false,
        revengeWin: null,
        closestLossScore: null,
        closestLossMargin: Number.POSITIVE_INFINITY,
      };
      agg.matches += 1;
      if (outcome === "win") agg.wins += 1;
      else if (outcome === "loss") agg.losses += 1;
      else agg.ties += 1;
      partners.set(key, agg);
    }

    for (const foe of foes) {
      const key = participantKey(foe);
      const agg = opponents.get(key) ?? {
        key,
        name: foe.name,
        username: foe.username,
        avatarColor: foe.avatarColor,
        avatarIcon: foe.avatarIcon,
        matches: 0,
        wins: 0,
        losses: 0,
        ties: 0,
        lostFirst: false,
        revengeWin: null,
        closestLossScore: null,
        closestLossMargin: Number.POSITIVE_INFINITY,
      };
      agg.matches += 1;
      if (outcome === "win") {
        agg.wins += 1;
        defeatedOpponentKeys.add(key);
        if (agg.lostFirst) {
          const gapElo = playerAvgElo !== null && opponentAvgElo !== null ? opponentAvgElo - playerAvgElo : 0;
          if (
            !agg.revengeWin ||
            gapElo > agg.revengeWin.gapElo ||
            (gapElo === agg.revengeWin.gapElo && diff > agg.revengeWin.margin)
          ) {
            agg.revengeWin = { scoreLine, margin: diff, gapElo };
          }
        }
      } else if (outcome === "loss") {
        agg.losses += 1;
        if (agg.wins === 0) agg.lostFirst = true;
        if (absMargin < agg.closestLossMargin) {
          agg.closestLossMargin = absMargin;
          agg.closestLossScore = scoreLine;
        }
      } else {
        agg.ties += 1;
      }
      opponents.set(key, agg);
    }
  }

  const decidedMatches = wins + losses;
  const winRatePercent = decidedMatches > 0 ? Math.round((wins / decidedMatches) * 100) : 0;
  const ratingDeltaElo =
    firstRatedBefore !== null && lastRatedAfter !== null ? lastRatedAfter - firstRatedBefore : null;
  const ratingDeltaDupr = ratingDeltaElo !== null ? formatDuprDelta(ratingDeltaElo) : null;

  // Page 1: Year Intro (always included)
  const introHeadline =
    totalMatches === 0
      ? `Ready for ${year} on court`
      : totalMatches >= 30
        ? `You lived on the court in ${year}`
        : totalMatches >= 12
          ? `A solid ${year} of rallies`
          : `Your ${year} first-season reel`;

  const introSubtitle =
    totalMatches === 0
      ? `No completed matches logged in ${year} yet. Step into a session to start building your season story.`
      : winRatePercent >= 60
        ? `${totalMatches} matches, ${winRatePercent}% wins — you brought serious heat this season.`
        : `${totalMatches} matches across ${sessionIds.size} ${sessionIds.size === 1 ? "session" : "sessions"} — every point counted.`;

  const yearIntroPage: RecapPageData = {
    kind: "year-intro",
    key: "year-intro",
    label: "Your Year",
    headline: introHeadline,
    subtitle: introSubtitle,
    totalMatches,
    wins,
    losses,
    ties,
    winRatePercent,
    totalSessions: sessionIds.size,
    ratingDeltaDupr,
    hasMatches: totalMatches > 0,
  };

  const candidates: CandidatePage[] = [];

  // Existing: You Were a Regular
  if (totalMatches >= MIN_MATCHES_FOR_REGULAR && activeWeekCounts.size > 0) {
    let peakMonthIdx = 0;
    for (let i = 1; i < 12; i += 1) {
      if (monthBuckets[i] > monthBuckets[peakMonthIdx]) peakMonthIdx = i;
    }
    const peakCount = monthBuckets[peakMonthIdx];
    const avgMatchesPerWeek = Number((totalMatches / activeWeekCounts.size).toFixed(1));
    candidates.push({
      priority: totalMatches >= 15 ? 78 : 62,
      category: "personal",
      conflictGroups: ["activity-cadence"],
      page: {
        kind: "regular",
        key: "regular",
        label: "Regular",
        headline: `${FULL_MONTH_LABELS[peakMonthIdx]} was your month`,
        subtitle: `You logged ${peakCount} ${peakCount === 1 ? "match" : "matches"} in ${FULL_MONTH_LABELS[peakMonthIdx]} and played across ${activeWeekCounts.size} ${activeWeekCounts.size === 1 ? "week" : "weeks"}.`,
        mostActiveMonthLabel: FULL_MONTH_LABELS[peakMonthIdx],
        mostActiveMonthMatches: peakCount,
        activeWeeks: activeWeekCounts.size,
        avgMatchesPerWeek,
        uniquePartners: partners.size,
        monthlyCounts: MONTH_LABELS.map((month, idx) => ({
          month,
          count: monthBuckets[idx],
          isPeak: idx === peakMonthIdx && peakCount > 0,
        })),
      },
    });
  }

  // Existing: Personality (scored so each player gets their most distinctive archetype)
  let archetype: string | null = null;
  if (totalMatches >= 1) {
    const partnerList = [...partners.values()].sort((a, b) => b.matches - a.matches);
    const topPartner = partnerList[0] ?? null;
    const topPartnerShare = topPartner && totalMatches > 0 ? topPartner.matches / totalMatches : 0;
    const closeWinRatePercent =
      closeMatchesCount > 0 ? Math.round((closeWinsCount / closeMatchesCount) * 100) : 0;
    const troughReboundElo =
      ratedElos.length >= 4 ? ratedElos[ratedElos.length - 1]! - Math.min(...ratedElos) : 0;
    const effectiveClimbElo = Math.max(
      ratingDeltaElo ?? 0,
      troughReboundElo >= 50 ? troughReboundElo : 0,
    );

    interface PersonalityCandidate {
      readonly score: number;
      readonly archetype: string;
      readonly headline: string;
      readonly description: string;
      readonly traits: readonly string[];
    }

    const personalityCandidates: PersonalityCandidate[] = [];

    if (decidedMatches >= 12 && winRatePercent >= 62) {
      personalityCandidates.push({
        score:
          50 +
          (winRatePercent - 62) * 1.8 +
          Math.min(18, (decidedMatches - 12) * 0.5) +
          (longestWinStreak >= 5 ? 8 : 0),
        archetype: "The Winning Machine",
        headline: "You came to win",
        description: `With a ${winRatePercent}% win rate across ${totalMatches} matches, opponents knew they were in for a long night.`,
        traits: [`${winRatePercent}% Win Rate`, `${longestWinStreak}-Game Streak`],
      });
    }

    if (biggestUpset && biggestUpset.gapElo >= 120) {
      personalityCandidates.push({
        score: 52 + (biggestUpset.gapElo - 120) * 0.25,
        archetype: "The Giant Slayer",
        headline: "Fearless under pressure",
        description: "Higher ratings didn't faze you — you thrived when the odds tilted the other way.",
        traits: [`+${formatDuprDelta(biggestUpset.gapElo).replace("+", "")} Upset`, "Clutch Underdog"],
      });
    }

    if (topPartner && topPartner.matches >= 5 && topPartnerShare >= 0.4) {
      personalityCandidates.push({
        score: 55 + (topPartnerShare - 0.4) * 70 + Math.min(15, (topPartner.matches - 5) * 1.2),
        archetype: "The Dynamic Duo",
        headline: "Better together",
        description: `You and ${topPartner.name} locked in on the same side of the net, building real court chemistry.`,
        traits: [`${topPartner.matches} Games w/ ${topPartner.name}`, "Telepathic Stacking"],
      });
    }

    if (partners.size >= 8 || groups.size >= 3) {
      personalityCandidates.push({
        score: 52 + Math.max(0, partners.size - 8) * 2.5 + Math.max(0, groups.size - 1) * 8,
        archetype: "The Social Butterfly",
        headline: "Everyone's favorite partner",
        description: `You teamed up with ${partners.size} different partners this season. No court was a stranger.`,
        traits: [`${partners.size} Unique Partners`, `${groups.size} ${groups.size === 1 ? "Group" : "Groups"}`],
      });
    }

    if (totalMatches >= 25 || activeWeekCounts.size >= 10 || sessionIds.size >= 10) {
      personalityCandidates.push({
        score:
          50 +
          Math.max(0, totalMatches - 25) * 0.55 +
          Math.max(0, activeWeekCounts.size - 6) * 1.6,
        archetype: "The Gym Rat",
        headline: "Always on the court",
        description: "If paddles were up and a court was open, you were already warmed up.",
        traits: [`${totalMatches} Matches`, `${activeWeekCounts.size} Active Weeks`],
      });
    }

    if (effectiveClimbElo >= 35) {
      personalityCandidates.push({
        score: 52 + (effectiveClimbElo - 35) * 0.38,
        archetype: "The Comeback Kid",
        headline: "Trending up all season",
        description: "You kept sharpening your game and finished stronger than you started.",
        traits: [`${ratingDeltaDupr ?? formatDuprDelta(effectiveClimbElo)} Rating`, "Relentless Learner"],
      });
    }

    if (closeMatchesCount >= 4 && closeWinsCount >= 3 && closeWinRatePercent >= 65) {
      personalityCandidates.push({
        score: 54 + (closeWinRatePercent - 65) * 0.9 + Math.min(18, (closeWinsCount - 3) * 3),
        archetype: "The Clutch Closer",
        headline: "Ice in your veins",
        description: `When games came down to two points, you delivered — winning ${closeWinsCount} of ${closeMatchesCount} tight finishes.`,
        traits: [`${closeWinsCount} Clutch Wins`, `${closeWinRatePercent}% Close-Game Rate`],
      });
    }

    if (totalMatches < 8) {
      personalityCandidates.push({
        score: 45,
        archetype: "The Rising Challenger",
        headline: "Just getting warmed up",
        description: "Every session this season set the tone for bigger runs ahead.",
        traits: [`${totalMatches} ${totalMatches === 1 ? "Match" : "Matches"}`, "Fresh Momentum"],
      });
    } else {
      personalityCandidates.push({
        score: 40,
        archetype: "The Steady Hand",
        headline: "Calm at the kitchen line",
        description: "Consistent, adaptable, and always ready for one more game.",
        traits: [`${totalMatches} Matches`, `${partners.size} Partners`],
      });
    }

    personalityCandidates.sort((a, b) => b.score - a.score);
    const winner = personalityCandidates[0]!;
    archetype = winner.archetype;

    candidates.push({
      priority: 82,
      category: "personal",
      page: {
        kind: "personality",
        key: "personality",
        label: "Personality",
        archetype: winner.archetype,
        headline: winner.headline,
        description: winner.description,
        traits: winner.traits,
      },
    });
  }

  // Existing: The Winning Numbers
  if (totalMatches >= MIN_MATCHES_FOR_WINNING_NUMBERS && wins >= 1) {
    const avgPointDiff = Number((totalDiff / totalMatches).toFixed(1));
    candidates.push({
      priority: longestWinStreak >= 4 || winRatePercent >= 55 ? 84 : 70,
      category: "competitive",
      page: {
        kind: "winning-numbers",
        key: "winning-numbers",
        label: "Winning Numbers",
        headline:
          longestWinStreak >= 5
            ? `${longestWinStreak} straight wins`
            : `${winRatePercent}% in the win column`,
        subtitle:
          avgPointDiff > 0
            ? `You outscored opponents by +${avgPointDiff} points per match on average.`
            : "Tight rallies and hard-fought finishes defined your scorecard.",
        winRatePercent,
        longestWinStreak,
        streakDateRange: longestWinStreak >= 2 ? formatStreakDateRange(longestStreakStart, longestStreakEnd) : null,
        avgPointDiff,
        mostDominantWin,
      },
    });
  }

  // Partner & Opponent aggregates
  const sortedPartners = [...partners.values()].sort((a, b) => b.matches - a.matches || b.wins - a.wins);
  const mostPlayedPartner = sortedPartners.find((p) => p.matches >= MIN_MATCHES_FOR_PARTNER) ?? null;
  const partnersWithDecided = [...partners.values()].filter((p) => p.wins + p.losses > 0);
  const sortByWinRate = (a: PersonAggregate, b: PersonAggregate) =>
    b.wins / (b.wins + b.losses) - a.wins / (a.wins + a.losses) || b.matches - a.matches;
  const bestRatePartner =
    partnersWithDecided
      .filter((p) => p.matches >= MIN_MATCHES_FOR_POWER_COUPLE && Math.round((p.wins / (p.wins + p.losses)) * 100) >= 55)
      .sort(sortByWinRate)[0] ??
    partnersWithDecided
      .filter((p) => p.matches >= 2 && p.wins >= 1)
      .sort(sortByWinRate)[0] ??
    partnersWithDecided
      .filter((p) => p.wins >= 1)
      .sort(sortByWinRate)[0] ??
    null;

  // Existing: Partner in Crime (Pop-up Chemistry)
  if (mostPlayedPartner || chemistryPartner) {
    const useChemFallback = !mostPlayedPartner && chemistryPartner !== null;
    const partnerName = mostPlayedPartner?.name ?? chemistryPartner!.name;
    const partnerUsername = mostPlayedPartner ? mostPlayedPartner.username : chemistryPartner!.username;
    const avatarColor = mostPlayedPartner?.avatarColor ?? chemistryPartner?.avatarColor ?? null;
    const avatarIcon = mostPlayedPartner?.avatarIcon ?? chemistryPartner?.avatarIcon ?? null;
    const matchesTogether = mostPlayedPartner?.matches ?? chemistryPartner!.matchesPlayed;
    const partnerDecided = mostPlayedPartner ? mostPlayedPartner.wins + mostPlayedPartner.losses : 0;
    const winRateTogether =
      partnerDecided > 0 ? Math.round((mostPlayedPartner!.wins / partnerDecided) * 100) : null;
    const matchesChemPartner =
      chemistryPartner &&
      ((mostPlayedPartner?.username && mostPlayedPartner.username === chemistryPartner.username) ||
        useChemFallback);
    const synergyPercent = matchesChemPartner ? chemistryPartner!.synergyPercent : null;
    candidates.push({
      priority: 89,
      required: true,
      category: "social",
      conflictGroups: ["chemistry-popup"],
      partnerKey: mostPlayedPartner?.key,
      page: {
        kind: "partner",
        key: "partner",
        label: "Partner",
        headline: useChemFallback ? "Your highest chemistry partner" : "Your partner in crime",
        subtitle: useChemFallback
          ? "The partner you clicked with best this season."
          : "The teammate you played the most matches with this season.",
        partnerName,
        partnerUsername,
        avatarColor,
        avatarIcon,
        matchesTogether,
        winRateTogether,
        synergyPercent,
      },
    });
  } else if (totalMatches === 0) {
    candidates.push({
      priority: 50,
      required: true,
      category: "social",
      page: {
        kind: "partner",
        key: "partner",
        label: "Partner",
        headline: "Your highest chemistry partner",
        subtitle: "No chemistry partner yet. Play doubles with partners who have player accounts to find who you click with.",
        partnerName: "",
        partnerUsername: null,
        avatarColor: null,
        avatarIcon: null,
        matchesTogether: 0,
        winRateTogether: null,
        synergyPercent: null,
      },
    });
  }

  // #2 It's Complicated & #13 The Loyalty Award (most-played partner >= 4)
  if (mostPlayedPartner && mostPlayedPartner.matches >= MIN_MATCHES_FOR_PARTNER_AWARDS && totalMatches > 0) {
    const sharePercent = Math.round((mostPlayedPartner.matches / totalMatches) * 100);
    const decided = mostPlayedPartner.wins + mostPlayedPartner.losses;
    const partnerWinRate = decided > 0 ? Math.round((mostPlayedPartner.wins / decided) * 100) : 0;

    candidates.push({
      priority: sharePercent >= 45 ? 86 : 71,
      category: "humorous",
      conflictGroups: ["same-partner-volume"],
      partnerKey: mostPlayedPartner.key,
      page: {
        kind: "its-complicated",
        key: "its-complicated",
        label: "It's Complicated",
        headline: "At this point, you're basically a package deal.",
        subtitle: `You and ${mostPlayedPartner.name} teamed up for ${sharePercent}% of your matches this season.`,
        partnerName: mostPlayedPartner.name,
        gamesTogether: mostPlayedPartner.matches,
        winRatePercent: partnerWinRate,
        sharePercent,
      },
    });

    candidates.push({
      priority: sharePercent >= 50 ? 85 : 69,
      category: "social",
      conflictGroups: ["same-partner-volume"],
      partnerKey: mostPlayedPartner.key,
      page: {
        kind: "loyalty-award",
        key: "loyalty-award",
        label: "Loyalty Award",
        headline: "You found your person.",
        subtitle: `${mostPlayedPartner.matches} games together — ${sharePercent}% of your entire season.`,
        partnerName: mostPlayedPartner.name,
        sharePercent,
        gamesTogether: mostPlayedPartner.matches,
      },
    });
  }

  // #6 The Power Couple (prefers 5+ matches & >=55% win rate, falls back so every doubles player sees it)
  if (bestRatePartner) {
    const decided = bestRatePartner.wins + bestRatePartner.losses;
    const rate = Math.round((bestRatePartner.wins / decided) * 100);
    candidates.push({
      priority: rate >= 75 ? 90 : 77,
      required: true,
      category: "competitive",
      partnerKey: bestRatePartner.key,
      page: {
        kind: "power-couple",
        key: "power-couple",
        label: "Power Couple",
        headline: "Some partnerships just work.",
        subtitle: `You and ${bestRatePartner.name} won ${rate}% of your ${bestRatePartner.matches} ${bestRatePartner.matches === 1 ? "game" : "games"} together.`,
        partnerName: bestRatePartner.name,
        gamesTogether: bestRatePartner.matches,
        winRatePercent: rate,
      },
    });
  }

  // #1 The Nemesis (most-played opponent >= 3)
  const sortedOpponents = [...opponents.values()].sort((a, b) => b.matches - a.matches);
  const topOpponent = sortedOpponents.find((o) => o.matches >= MIN_MATCHES_FOR_NEMESIS) ?? null;
  if (topOpponent) {
    const recordStatus: "winning" | "losing" | "even" =
      topOpponent.wins > topOpponent.losses
        ? "winning"
        : topOpponent.wins < topOpponent.losses
          ? "losing"
          : "even";
    const nemesisSub =
      recordStatus === "winning"
        ? `You faced ${topOpponent.name} ${topOpponent.matches} times and hold a ${topOpponent.wins}–${topOpponent.losses} edge.`
        : recordStatus === "losing"
          ? `${topOpponent.name} leads the ${topOpponent.matches}-match series ${topOpponent.losses}–${topOpponent.wins}.`
          : `Deadlocked at ${topOpponent.wins}–${topOpponent.losses} across ${topOpponent.matches} battles with ${topOpponent.name}.`;

    candidates.push({
      priority: topOpponent.matches >= 5 ? 85 : 72,
      category: "competitive",
      opponentKey: topOpponent.key,
      page: {
        kind: "nemesis",
        key: "nemesis",
        label: "The Nemesis",
        headline: "You two need to work things out.",
        subtitle: nemesisSub,
        opponentName: topOpponent.name,
        opponentUsername: topOpponent.username,
        avatarColor: topOpponent.avatarColor,
        avatarIcon: topOpponent.avatarIcon,
        matchesAgainst: topOpponent.matches,
        winsAgainst: topOpponent.wins,
        lossesAgainst: topOpponent.losses,
        recordStatus,
      },
    });
  }

  // #12 The Serial Rematcher (most repeated opponent >= 4)
  if (topOpponent && topOpponent.matches >= MIN_MATCHES_FOR_SERIAL_REMATCH) {
    candidates.push({
      priority: 73,
      category: "humorous",
      opponentKey: topOpponent.key,
      page: {
        kind: "serial-rematcher",
        key: "serial-rematcher",
        label: "Serial Rematcher",
        headline: "Surely it'll go differently this time.",
        subtitle: `You and ${topOpponent.name} ran it back ${topOpponent.matches} times this season.`,
        opponentName: topOpponent.name,
        matchesCount: topOpponent.matches,
        recordLabel: `${topOpponent.wins}–${topOpponent.losses}${topOpponent.ties > 0 ? `–${topOpponent.ties}` : ""}`,
      },
    });
  }

  // #3 The Unfinished Business (opponent never beaten, >= 2 attempts)
  const unfinishedOpponent =
    sortedOpponents.find(
      (o) => o.wins === 0 && o.losses >= MIN_MATCHES_FOR_UNFINISHED && o.closestLossScore !== null,
    ) ?? null;
  if (unfinishedOpponent && unfinishedOpponent.closestLossScore) {
    candidates.push({
      priority: unfinishedOpponent.losses >= 3 ? 83 : 70,
      category: "humorous",
      opponentKey: unfinishedOpponent.key,
      page: {
        kind: "unfinished-business",
        key: "unfinished-business",
        label: "Unfinished Business",
        headline: "There's one person you still haven't figured out.",
        subtitle: `0–${unfinishedOpponent.losses} against ${unfinishedOpponent.name} so far — next season is yours.`,
        opponentName: unfinishedOpponent.name,
        attempts: unfinishedOpponent.matches,
        closestScoreLine: unfinishedOpponent.closestLossScore,
      },
    });
  }

  // #4 The Revenge Tour
  const revengeTargets = [...opponents.values()].filter((o) => o.revengeWin !== null);
  if (revengeTargets.length > 0) {
    const bestRevenge = revengeTargets.sort(
      (a, b) =>
        (b.revengeWin!.gapElo - a.revengeWin!.gapElo) ||
        (b.revengeWin!.margin - a.revengeWin!.margin),
    )[0]!;
    candidates.push({
      priority: revengeTargets.length >= 2 ? 84 : 74,
      category: "competitive",
      page: {
        kind: "revenge-tour",
        key: "revenge-tour",
        label: "Revenge Tour",
        headline: "You remembered that loss.",
        subtitle: `After falling to ${bestRevenge.name} earlier, you flipped the script with a ${bestRevenge.revengeWin!.scoreLine} win.`,
        revengeWinsCount: revengeTargets.length,
        topOpponentName: bestRevenge.name,
        rematchScoreLine: bestRevenge.revengeWin!.scoreLine,
      },
    });
  }

  // #5 The Giant Slayer
  if (biggestUpset) {
    candidates.push({
      priority: biggestUpset.gapElo >= 60 ? 92 : 79,
      category: "competitive",
      conflictGroups: ["upset-highlight"],
      page: {
        kind: "giant-slayer",
        key: "giant-slayer",
        label: "Giant Slayer",
        headline: "Ratings are just suggestions.",
        subtitle: `Outrated on paper in ${biggestUpset.groupName}, your squad took it by +${biggestUpset.margin} pts.`,
        playerDupr: formatDupr(biggestUpset.playerAvgElo),
        opponentDupr: formatDupr(biggestUpset.opponentAvgElo),
        gapDupr: `+${Number((biggestUpset.gapElo / ELO_PER_DUPR).toFixed(2))}`,
        scoreLine: biggestUpset.scoreLine,
        margin: biggestUpset.margin,
        groupName: biggestUpset.groupName,
        playerSquadLabel: biggestUpset.playerSquadLabel,
        opponentSquadLabel: biggestUpset.opponentSquadLabel,
      },
    });
  }

  // #20 The Plot Twist (unexpected loss against lower-rated opponent)
  if (biggestPlotTwist) {
    const useAltCopy = biggestPlotTwist.gapElo >= 60;
    candidates.push({
      priority: biggestPlotTwist.gapElo >= 60 ? 80 : 66,
      category: "humorous",
      page: {
        kind: "plot-twist",
        key: "plot-twist",
        label: "The Plot Twist",
        headline: useAltCopy ? "The ratings committee would like a word." : "Well, that didn't go as planned.",
        subtitle: `You were favored by ${Number((biggestPlotTwist.gapElo / ELO_PER_DUPR).toFixed(2))} DUPR against ${biggestPlotTwist.opponentLabel}, and still dropped it ${biggestPlotTwist.scoreLine}.`,
        opponentLabel: biggestPlotTwist.opponentLabel,
        gapDupr: `${Number((biggestPlotTwist.gapElo / ELO_PER_DUPR).toFixed(2))}`,
        scoreLine: biggestPlotTwist.scoreLine,
      },
    });
  }

  // #7 The People's Champion & #16 The Group Celebrity
  const totalUniquePeople = new Set([...partners.keys(), ...opponents.keys()]).size;
  if (groupMemberCount >= 4 && totalUniquePeople >= 3) {
    const coverage = Math.min(100, Math.round((totalUniquePeople / Math.max(1, groupMemberCount - 1)) * 100));
    candidates.push({
      priority: coverage >= 60 ? 83 : 68,
      category: "social",
      conflictGroups: ["social-reach"],
      page: {
        kind: "peoples-champion",
        key: "peoples-champion",
        label: "People's Champion",
        headline: "You know practically everyone.",
        subtitle: `You shared the court with ${coverage}% of your group across ${partners.size} partners and ${opponents.size} opponents.`,
        uniquePartners: partners.size,
        uniqueOpponents: opponents.size,
        groupCoveragePercent: coverage,
      },
    });
  }

  if (totalUniquePeople >= 5) {
    const mostPlayedPerson =
      [...partners.values(), ...opponents.values()].sort((a, b) => b.matches - a.matches)[0] ?? null;
    if (mostPlayedPerson) {
      candidates.push({
        priority: 75,
        category: "social",
        conflictGroups: ["social-reach"],
        page: {
          kind: "group-celebrity",
          key: "group-celebrity",
          label: "Group Celebrity",
          headline: "Your name came up a lot.",
          subtitle: `${partners.size} partners, ${opponents.size} opponents — and ${mostPlayedPerson.name} saw you most.`,
          uniquePartners: partners.size,
          uniqueOpponents: opponents.size,
          topPersonName: mostPlayedPerson.name,
          topPersonMatches: mostPlayedPerson.matches,
        },
      });
    }
  }

  // #8 Chronically Booked (prioritized for players who played regularly)
  if (totalMatches >= 5 && activeDayCounts.size >= 2) {
    const maxGamesInWeek = Math.max(...activeWeekCounts.values());
    const maxGamesInDay = Math.max(...activeDayCounts.values());
    const playedRegularly =
      activeWeekCounts.size >= 3 ||
      activeDayCounts.size >= 4 ||
      totalMatches >= 12 ||
      maxGamesInWeek >= 8 ||
      maxGamesInDay >= 5;
    candidates.push({
      priority: playedRegularly ? 95 : 67,
      category: "humorous",
      conflictGroups: ["activity-cadence"],
      page: {
        kind: "chronically-booked",
        key: "chronically-booked",
        label: "Chronically Booked",
        headline: "Do you do anything besides play pickleball?",
        subtitle: `You peaked at ${maxGamesInWeek} games in a single week and ${maxGamesInDay} in one day.`,
        maxGamesInWeek,
        maxGamesInDay,
        activeDays: activeDayCounts.size,
        calendarYear: year,
        dailyCounts: [...activeDayCounts.entries()]
          .sort(([a], [b]) => a.localeCompare(b))
          .map(([day, count]) => ({ day, count })),
      },
    });
  }

  // #9 The Plot Armor (close wins)
  if (closeMatchesCount >= 3 && closeWinsCount >= 2) {
    const closeWinRatePercent = Math.round((closeWinsCount / closeMatchesCount) * 100);
    if (closeWinRatePercent >= 50 && closestVictory) {
      candidates.push({
        priority: closeWinRatePercent >= 70 ? 85 : 74,
        category: "humorous",
        page: {
          kind: "plot-armor",
          key: "plot-armor",
          label: "The Plot Armor",
          headline: "Somehow, you keep getting away with it.",
          subtitle: `You won ${closeWinRatePercent}% of your nail-biters decided by ${CLOSE_GAME_MARGIN} points or less.`,
          closeWins: closeWinsCount,
          closeWinRatePercent,
          closestVictoryScore: closestVictory.scoreLine,
        },
      });
    }
  }

  // #10 The Almost-There Award (narrow losses)
  if (narrowLossesCount >= 2 && closestLoss) {
    candidates.push({
      priority: narrowLossesCount >= 4 ? 79 : 66,
      category: "humorous",
      page: {
        kind: "almost-there",
        key: "almost-there",
        label: "Almost-There",
        headline: "One point. That's all it took.",
        subtitle: `${narrowLossesCount} heartbreakers decided by ${CLOSE_GAME_MARGIN} points or less — including ${closestLoss.scoreLine}.`,
        narrowLosses: narrowLossesCount,
        closestLossScore: closestLoss.scoreLine,
        closestLossOpponent: closestLoss.opponentLabel,
      },
    });
  }

  // #11 The Group Menace (player's own wins against unique opponents)
  if (defeatedOpponentKeys.size >= 4 && wins >= 6) {
    candidates.push({
      priority: defeatedOpponentKeys.size >= 8 ? 84 : 71,
      category: "competitive",
      conflictGroups: ["menace-villain"],
      page: {
        kind: "group-menace",
        key: "group-menace",
        label: "Group Menace",
        headline: "Someone needs to stop you.",
        subtitle: `You racked up ${wins} wins against ${defeatedOpponentKeys.size} different opponents this season.`,
        uniqueOpponentsDefeated: defeatedOpponentKeys.size,
        totalWins: wins,
      },
    });
  }

  // #14 The Glow-Up, #15 The Comeback Arc, or Rating Journey
  let ratingHighlightForWrap: string | null = null;
  if (ratedElos.length >= MIN_RATED_MATCHES_FOR_JOURNEY + 1 && firstRatedBefore !== null && lastRatedAfter !== null) {
    const peakElo = Math.max(...ratedElos);
    const troughElo = Math.min(...ratedElos);
    const netElo = lastRatedAfter - firstRatedBefore;
    const startDupr = formatDupr(firstRatedBefore);
    const endDupr = formatDupr(lastRatedAfter);
    const deltaStr = formatDuprDelta(netElo);
    ratingHighlightForWrap = `${startDupr} → ${endDupr} (${deltaStr})`;

    if (netElo >= 12) {
      candidates.push({
        priority: netElo >= 60 ? 91 : 83,
        category: "personal",
        conflictGroups: ["rating-story"],
        page: {
          kind: "glow-up",
          key: "glow-up",
          label: "The Glow-Up",
          headline: "Look at you go.",
          subtitle: `You climbed from ${startDupr} to ${endDupr} (${deltaStr} DUPR) with a season peak of ${formatDupr(peakElo)}.`,
          startDupr,
          endDupr,
          netDeltaDupr: deltaStr,
          peakDupr: formatDupr(peakElo),
          points: ratedElos,
        },
      });
    } else if (netElo <= -12 || maxDeclineElo >= 40) {
      const recovered = netElo >= 0;
      candidates.push({
        priority: 86,
        category: "personal",
        conflictGroups: ["rating-story"],
        page: {
          kind: "comeback-arc",
          key: "comeback-arc",
          label: "Comeback Arc",
          headline: "Your story isn't finished.",
          subtitle: recovered
            ? "You weathered a mid-season dip and battled your way back up."
            : "You tested yourself against tough matchups all season — the groundwork for next season's surge is set.",
          startDupr,
          endDupr,
          deltaDupr: deltaStr,
          detailNote: recovered ? "Bounced back from mid-season dip" : "Played up against tough competition",
          points: ratedElos,
        },
      });
    } else {
      const arc = classifyRatingArc(firstRatedBefore, lastRatedAfter, peakElo, troughElo);
      candidates.push({
        priority: 82,
        category: "personal",
        conflictGroups: ["rating-story"],
        page: {
          kind: "rating-journey",
          key: "rating-journey",
          label: "Rating Journey",
          arcTitle: arc.arcTitle,
          headline: arc.headline,
          subtitle: arc.subtitle,
          startDupr,
          endDupr,
          peakDupr: formatDupr(peakElo),
          deltaDupr: deltaStr,
          points: ratedElos,
        },
      });
    }
  }

  // Existing: Group Identity
  const sortedGroups = [...groups.values()].sort((a, b) => b.matches - a.matches);
  const topGroup = sortedGroups[0] ?? null;
  if (topGroup && topGroup.matches >= MIN_MATCHES_FOR_GROUP_IDENTITY) {
    const groupDecided = topGroup.wins + topGroup.losses;
    const topGroupWinRate = groupDecided > 0 ? Math.round((topGroup.wins / groupDecided) * 100) : 0;
    const share = totalMatches > 0 ? topGroup.matches / totalMatches : 1;
    const milestone =
      groups.size >= 3
        ? `Club Hopper · ${groups.size} Groups`
        : share >= 0.8
          ? "Home Court Hero"
          : `${topGroup.matches} Group Matches`;

    candidates.push({
      priority: groups.size >= 2 ? 74 : 58,
      category: "personal",
      page: {
        kind: "group-identity",
        key: "group-identity",
        label: "Group Identity",
        headline: topGroup.groupName,
        subtitle:
          groups.size > 1
            ? `Your home base for ${topGroup.matches} matches out of ${groups.size} groups you played in.`
            : `All ${topGroup.matches} of your matches this season went down with this crew.`,
        topGroupName: topGroup.groupName,
        topGroupMatches: topGroup.matches,
        topGroupWinRate,
        groupCount: groups.size,
        milestone,
      },
    });
  }

  // Group-wide pages (#17 Dynamic Duo, #18 Upset of the Season, #19 Group Villain)
  if (topGroup && topGroup.matches >= MIN_MATCHES_FOR_GROUP_WIDE && groupMatches.length > 0) {
    const pairStats = new Map<
      string,
      { names: [string, string]; matches: number; wins: number; losses: number }
    >();
    const playerDefeated = new Map<
      string,
      { name: string; accountId: string | null; wins: number; defeated: Set<string> }
    >();
    let groupUpset: {
      gapElo: number;
      winnersLabel: string;
      opponentsLabel: string;
      scoreLine: string;
    } | null = null;

    for (const gm of groupMatches) {
      const t1 = gm.participants.filter((p) => p.team === 1);
      const t2 = gm.participants.filter((p) => p.team === 2);
      const t1Won = gm.team1Score > gm.team2Score;
      const t2Won = gm.team2Score > gm.team1Score;

      // Group Dynamic Duo (doubles pairs)
      for (const [teamPlayers, won, lost] of [
        [t1, t1Won, t2Won],
        [t2, t2Won, t1Won],
      ] as const) {
        if (teamPlayers.length === 2) {
          const sortedPair = [...teamPlayers].sort((a, b) =>
            participantKey(a).localeCompare(participantKey(b)),
          );
          const pairKey = `${participantKey(sortedPair[0]!)}|${participantKey(sortedPair[1]!)}`;
          const entry = pairStats.get(pairKey) ?? {
            names: [sortedPair[0]!.name, sortedPair[1]!.name],
            matches: 0,
            wins: 0,
            losses: 0,
          };
          entry.matches += 1;
          if (won) entry.wins += 1;
          if (lost) entry.losses += 1;
          pairStats.set(pairKey, entry);
        }
      }

      // Group Villain (unique opponents defeated + total wins)
      if (t1Won || t2Won) {
        const winners = t1Won ? t1 : t2;
        const losers = t1Won ? t2 : t1;
        for (const w of winners) {
          const wKey = participantKey(w);
          const entry = playerDefeated.get(wKey) ?? {
            name: w.name,
            accountId: w.accountId,
            wins: 0,
            defeated: new Set<string>(),
          };
          entry.wins += 1;
          for (const l of losers) entry.defeated.add(participantKey(l));
          playerDefeated.set(wKey, entry);
        }

        // Group Upset of the Season
        if (gm.rated) {
          const wRatings = winners.filter((p) => p.ratingBefore !== null).map((p) => p.ratingBefore as number);
          const lRatings = losers.filter((p) => p.ratingBefore !== null).map((p) => p.ratingBefore as number);
          if (wRatings.length > 0 && lRatings.length > 0) {
            const wAvg = wRatings.reduce((a, b) => a + b, 0) / wRatings.length;
            const lAvg = lRatings.reduce((a, b) => a + b, 0) / lRatings.length;
            const gapElo = lAvg - wAvg;
            if (gapElo >= MIN_GROUP_UPSET_GAP_ELO && (!groupUpset || gapElo > groupUpset.gapElo)) {
              const winScore = t1Won ? gm.team1Score : gm.team2Score;
              const loseScore = t1Won ? gm.team2Score : gm.team1Score;
              groupUpset = {
                gapElo,
                winnersLabel: formatSquadLabel(winners.map((p) => p.name), "Winners"),
                opponentsLabel: formatSquadLabel(losers.map((p) => p.name), "Opponents"),
                scoreLine: `${winScore}–${loseScore}`,
              };
            }
          }
        }
      }
    }

    const topGroupDuo =
      [...pairStats.values()]
        .filter((p) => p.matches >= MIN_MATCHES_FOR_POWER_COUPLE)
        .sort((a, b) => b.matches - a.matches || b.wins - a.wins)[0] ?? null;
    if (topGroupDuo) {
      const decided = topGroupDuo.wins + topGroupDuo.losses;
      const duoWinRate = decided > 0 ? Math.round((topGroupDuo.wins / decided) * 100) : 0;
      candidates.push({
        priority: 72,
        category: "group",
        page: {
          kind: "dynamic-duo",
          key: "dynamic-duo",
          label: "Dynamic Duo",
          headline: "Two paddles. One brain cell.",
          subtitle: `The most-played pairing in ${topGroup.groupName} teamed up ${topGroupDuo.matches} times.`,
          pairLabel: `${topGroupDuo.names[0]} & ${topGroupDuo.names[1]}`,
          gamesTogether: topGroupDuo.matches,
          winRatePercent: duoWinRate,
        },
      });
    }

    if (groupUpset) {
      candidates.push({
        priority: 76,
        category: "group",
        conflictGroups: ["upset-highlight"],
        page: {
          kind: "upset-of-the-season",
          key: "upset-of-the-season",
          label: "Season Upset",
          headline: "Nobody saw that coming.",
          subtitle: `The biggest upset in ${topGroup.groupName} this season.`,
          winnersLabel: groupUpset.winnersLabel,
          opponentsLabel: groupUpset.opponentsLabel,
          gapDupr: `+${Number((groupUpset.gapElo / ELO_PER_DUPR).toFixed(2))}`,
          scoreLine: groupUpset.scoreLine,
        },
      });
    }

    const topVillain =
      [...playerDefeated.values()]
        .filter((p) => p.defeated.size >= 3)
        .sort((a, b) => b.defeated.size - a.defeated.size || b.wins - a.wins)[0] ?? null;
    if (topVillain) {
      const isSelf = topVillain.accountId === accountId;
      candidates.push({
        priority: 74,
        category: "group",
        conflictGroups: isSelf ? ["menace-villain"] : undefined,
        page: {
          kind: "group-villain",
          key: "group-villain",
          label: "Group Villain",
          headline: "You can't keep getting away with this.",
          subtitle: `${topVillain.name} defeated ${topVillain.defeated.size} different players across ${topVillain.wins} wins.`,
          playerName: topVillain.name,
          uniquePlayersDefeated: topVillain.defeated.size,
          totalWins: topVillain.wins,
        },
      });
    }
  }

  // Dynamic middle-page selection with required chapters, category diversity & anti-duplication
  const selected: CandidatePage[] = [];
  const usedConflictGroups = new Set<string>();
  const usedKeys = new Set<string>();

  const canSelect = (cand: CandidatePage): boolean => {
    if (usedKeys.has(cand.page.key)) return false;
    if (cand.conflictGroups?.some((g) => usedConflictGroups.has(g))) return false;

    // Avoid Power Couple + Loyalty Award / It's Complicated featuring the exact same partner
    if (cand.partnerKey) {
      for (const s of selected) {
        if (s.partnerKey === cand.partnerKey) {
          const pairKinds = new Set([cand.page.kind, s.page.kind]);
          if (
            (pairKinds.has("power-couple") && pairKinds.has("loyalty-award")) ||
            (pairKinds.has("power-couple") && pairKinds.has("its-complicated"))
          ) {
            return false;
          }
        }
      }
    }

    // Avoid Nemesis + Unfinished Business or Nemesis + Serial Rematcher featuring the exact same opponent
    if (cand.opponentKey) {
      for (const s of selected) {
        if (s.opponentKey === cand.opponentKey) {
          const oppKinds = new Set([cand.page.kind, s.page.kind]);
          if (
            (oppKinds.has("nemesis") && oppKinds.has("unfinished-business")) ||
            (oppKinds.has("nemesis") && oppKinds.has("serial-rematcher"))
          ) {
            return false;
          }
        }
      }
    }

    return true;
  };

  const accept = (cand: CandidatePage) => {
    selected.push(cand);
    usedKeys.add(cand.page.key);
    for (const g of cand.conflictGroups ?? []) usedConflictGroups.add(g);
  };

  const byPriority = [...candidates].sort((a, b) => b.priority - a.priority);

  // Pass 0: Always include required chapters (e.g. Partner in Crime, Power Couple)
  for (const cand of byPriority) {
    if (selected.length >= MAX_MIDDLE_PAGES) break;
    if (cand.required && canSelect(cand)) accept(cand);
  }

  // Pass 1: Ensure a balanced mix across remaining categories
  const desiredCategories: RecapCategory[] = ["personal", "competitive", "social", "humorous", "group"];
  for (const cat of desiredCategories) {
    if (selected.length >= MAX_MIDDLE_PAGES) break;
    if (selected.some((s) => s.category === cat)) continue;
    const pick = byPriority.find((c) => c.category === cat && canSelect(c));
    if (pick) accept(pick);
  }

  // Pass 2: Fill remaining slots up to MAX_MIDDLE_PAGES by highest priority
  for (const cand of byPriority) {
    if (selected.length >= MAX_MIDDLE_PAGES) break;
    if (canSelect(cand)) accept(cand);
  }

  const naturalOrder: RecapPageData["kind"][] = [
    "regular",
    "chronically-booked",
    "personality",
    "winning-numbers",
    "plot-armor",
    "almost-there",
    "partner",
    "power-couple",
    "its-complicated",
    "loyalty-award",
    "nemesis",
    "serial-rematcher",
    "unfinished-business",
    "revenge-tour",
    "giant-slayer",
    "plot-twist",
    "glow-up",
    "comeback-arc",
    "rating-journey",
    "peoples-champion",
    "group-celebrity",
    "group-menace",
    "group-identity",
    "dynamic-duo",
    "upset-of-the-season",
    "group-villain",
  ];
  const orderIndex = new Map(naturalOrder.map((k, idx) => [k, idx]));
  const orderedMiddlePages = selected
    .map((s) => s.page)
    .sort((a, b) => (orderIndex.get(a.kind) ?? 999) - (orderIndex.get(b.kind) ?? 999));

  const pages: RecapPageData[] = [yearIntroPage, ...orderedMiddlePages];

  if (totalMatches >= 1) {
    const totalSessions = sessionIds.size;
    const activeDays = activeDayCounts.size;
    const bestDuoName = bestRatePartner?.name ?? chemistryPartner?.name ?? null;
    const bestDuoDecided = bestRatePartner ? bestRatePartner.wins + bestRatePartner.losses : 0;
    const bestDuoWinRatePercent =
      bestRatePartner && bestDuoDecided > 0 ? Math.round((bestRatePartner.wins / bestDuoDecided) * 100) : null;

    let wrapPeakMonthIdx = 0;
    for (let i = 1; i < 12; i += 1) {
      if (monthBuckets[i] > monthBuckets[wrapPeakMonthIdx]) wrapPeakMonthIdx = i;
    }
    const wrapPeakMonthCount = monthBuckets[wrapPeakMonthIdx];
    const standoutStat = pickWrapStandoutStat(orderedMiddlePages, {
      longestWinStreak,
      uniquePartners: partners.size,
      mostActiveMonthLabel: wrapPeakMonthCount > 0 ? FULL_MONTH_LABELS[wrapPeakMonthIdx] : null,
      mostActiveMonthMatches: wrapPeakMonthCount,
    });

    const sessionsLabel = `${totalSessions} ${totalSessions === 1 ? "session" : "sessions"}`;
    const bestDuoLabel = bestDuoName
      ? bestDuoWinRatePercent !== null
        ? `${bestDuoName} (${bestDuoWinRatePercent}%)`
        : bestDuoName
      : null;

    const shareLines = [
      `My ${year} Pickleball Recap`,
      archetype ? `Archetype: ${archetype}` : null,
      `${totalMatches} ${totalMatches === 1 ? "match" : "matches"} across ${sessionsLabel}`,
      bestDuoLabel ? `Best duo: ${bestDuoLabel}` : null,
      ratingHighlightForWrap ? `Rating: ${ratingHighlightForWrap}` : null,
      standoutStat ? `${standoutStat.label}: ${standoutStat.value}` : null,
    ].filter(Boolean);

    pages.push({
      kind: "wrap",
      key: "wrap",
      label: "That's a Wrap",
      headline: "That's a wrap",
      playerName,
      year,
      archetype,
      totalMatches,
      totalSessions,
      activeDays,
      bestDuoName,
      bestDuoWinRatePercent,
      ratingHighlight: ratingHighlightForWrap,
      standoutStat,
      shareText: shareLines.join("\n"),
    });
  }

  return {
    year,
    playerName,
    totalMatches,
    pages,
  };
}

function pickWrapStandoutStat(
  orderedMiddlePages: readonly RecapPageData[],
  fallback: {
    readonly longestWinStreak: number;
    readonly uniquePartners: number;
    readonly mostActiveMonthLabel: string | null;
    readonly mostActiveMonthMatches: number;
  },
): { readonly label: string; readonly value: string } | null {
  const byKind = new Map(orderedMiddlePages.map((p) => [p.kind, p]));

  const giantSlayer = byKind.get("giant-slayer");
  if (giantSlayer?.kind === "giant-slayer") {
    return { label: "Biggest Upset", value: `+${giantSlayer.gapDupr} DUPR (${giantSlayer.scoreLine})` };
  }

  const plotArmor = byKind.get("plot-armor");
  if (plotArmor?.kind === "plot-armor") {
    return { label: "Clutch Wins", value: `${plotArmor.closeWins} (${plotArmor.closeWinRatePercent}%)` };
  }

  const revengeTour = byKind.get("revenge-tour");
  if (revengeTour?.kind === "revenge-tour") {
    return {
      label: "Rematch Wins",
      value: `${revengeTour.revengeWinsCount} ${revengeTour.revengeWinsCount === 1 ? "win" : "wins"}`,
    };
  }

  const winningNumbers = byKind.get("winning-numbers");
  if (winningNumbers?.kind === "winning-numbers" && winningNumbers.longestWinStreak >= 3) {
    return { label: "Best Streak", value: `${winningNumbers.longestWinStreak} wins in a row` };
  }

  const booked = byKind.get("chronically-booked");
  if (booked?.kind === "chronically-booked") {
    return { label: "Peak Week", value: `${booked.maxGamesInWeek} games` };
  }

  const menace = byKind.get("group-menace");
  if (menace?.kind === "group-menace") {
    return { label: "Rivals Beaten", value: `${menace.uniqueOpponentsDefeated} players` };
  }

  const champion = byKind.get("peoples-champion");
  if (champion?.kind === "peoples-champion") {
    return { label: "Court Circle", value: `${champion.uniquePartners} partners` };
  }

  const celebrity = byKind.get("group-celebrity");
  if (celebrity?.kind === "group-celebrity") {
    return { label: "Court Circle", value: `${celebrity.uniquePartners} partners` };
  }

  const regular = byKind.get("regular");
  if (regular?.kind === "regular") {
    return { label: "Peak Month", value: `${regular.mostActiveMonthLabel} (${regular.mostActiveMonthMatches})` };
  }

  const nemesis = byKind.get("nemesis");
  if (nemesis?.kind === "nemesis") {
    return { label: "Top Rival", value: `${nemesis.opponentName} (${nemesis.winsAgainst}-${nemesis.lossesAgainst})` };
  }

  const rematcher = byKind.get("serial-rematcher");
  if (rematcher?.kind === "serial-rematcher") {
    return { label: "Top Matchup", value: `${rematcher.opponentName} (${rematcher.matchesCount}x)` };
  }

  const groupIdentity = byKind.get("group-identity");
  if (groupIdentity?.kind === "group-identity") {
    return { label: "Home Court", value: groupIdentity.topGroupName };
  }

  if (fallback.longestWinStreak >= 2) {
    return { label: "Best Streak", value: `${fallback.longestWinStreak} wins` };
  }

  if (fallback.uniquePartners > 0) {
    return {
      label: "Court Circle",
      value: `${fallback.uniquePartners} ${fallback.uniquePartners === 1 ? "partner" : "partners"}`,
    };
  }

  if (fallback.mostActiveMonthLabel) {
    return {
      label: "Peak Month",
      value:
        fallback.mostActiveMonthMatches > 1
          ? `${fallback.mostActiveMonthLabel} (${fallback.mostActiveMonthMatches})`
          : fallback.mostActiveMonthLabel,
    };
  }

  return null;
}

export function getWrapSummaryRows(
  page: Extract<RecapPageData, { kind: "wrap" }>,
): readonly { readonly label: string; readonly value: string }[] {
  const sessionsValue =
    page.activeDays > 0 && page.activeDays !== page.totalSessions
      ? `${page.totalSessions} (${page.activeDays} ${page.activeDays === 1 ? "day" : "days"})`
      : String(page.totalSessions);

  const bestDuoValue = page.bestDuoName
    ? page.bestDuoWinRatePercent !== null
      ? `${page.bestDuoName} (${page.bestDuoWinRatePercent}%)`
      : page.bestDuoName
    : "Solo / Open";

  const rows: { readonly label: string; readonly value: string }[] = [
    { label: "Sessions", value: sessionsValue },
    { label: "Best Duo", value: bestDuoValue },
    { label: "Rating", value: page.ratingHighlight ?? "Unrated" },
  ];

  if (page.standoutStat) {
    rows.push({ label: page.standoutStat.label, value: page.standoutStat.value });
  }

  return rows;
}
