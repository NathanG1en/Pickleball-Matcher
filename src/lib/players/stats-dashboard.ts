import { eloToDupr } from "@/lib/domain/rating-display";
import { expectedScore, teamRating } from "@/lib/matchmaking/rating";
import type {
  PlayerRecapMatch,
  PlayerSessionHistoryRecord,
} from "@/lib/domain/types";

export type StatsTimeRange = "7d" | "30d" | "90d" | "all";

export const STATS_TIME_RANGES: readonly StatsTimeRange[] = ["7d", "30d", "90d", "all"];

export interface TimeRangePartnerRecord {
  readonly accountId: string;
  readonly username: string;
  readonly name: string;
  readonly wins: number;
  readonly losses: number;
  readonly games: number;
  readonly winRate: number;
}

export interface StatsRangeSnapshot {
  readonly range: StatsTimeRange;
  readonly gamesPlayed: number;
  readonly sessionsPlayed: number;
  readonly activeWeekStreak: number;
  readonly wins: number;
  readonly losses: number;
  readonly winRate: number | null;
  /** Change in win rate percentage points vs. the immediately preceding window (null for "all" or no prior games). */
  readonly winRateTrend: number | null;
  readonly avgOpponentDupr: number | null;
  /** Change in average opponent DUPR vs. the immediately preceding window. */
  readonly avgOpponentDuprTrend: number | null;
  readonly avgScoreFor: number | null;
  readonly avgScoreAgainst: number | null;
  readonly avgMargin: number | null;
  /** Change in average score margin vs. the immediately preceding window. */
  readonly avgMarginTrend: number | null;
  readonly underdogWins: number;
  readonly underdogLosses: number;
  readonly underdogWinRate: number | null;
  readonly expectedWinRate: number | null;
  readonly ratedWinRate: number | null;
  /** Actual rated win rate minus Elo expected win rate in percentage points. */
  readonly winRateVsExpected: number | null;
  readonly closeWins: number;
  readonly closeLosses: number;
  readonly closeWinRate: number | null;
  readonly longestWinStreak: number;
  readonly mostGamesInDay: number;
  readonly recentResults: readonly ("W" | "L")[];
  readonly ratingDeltaDupr: number | null;
  readonly peakDupr: number | null;
  readonly bestSessionGainDupr: number | null;
  readonly partnerRecords: readonly TimeRangePartnerRecord[];
}

export interface RecentGameResult {
  readonly matchId: string;
  readonly completedAt: Date;
  readonly won: boolean;
  readonly ownScore: number;
  readonly oppScore: number;
  readonly opponents: readonly string[];
  readonly partner: string | null;
}

export interface PersonalStatsDashboardData {
  readonly defaultRange: StatsTimeRange;
  readonly ranges: Record<StatsTimeRange, StatsRangeSnapshot>;
  readonly recentGames: readonly RecentGameResult[];
}

const DAY_MS = 24 * 60 * 60 * 1000;
const WEEK_MS = 7 * DAY_MS;

const RANGE_DAYS: Record<Exclude<StatsTimeRange, "all">, number> = {
  "7d": 7,
  "30d": 30,
  "90d": 90,
};

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

function round3(value: number): number {
  return Math.round(value * 1000) / 1000;
}

function calcWinRate(wins: number, total: number): number | null {
  if (total <= 0) return null;
  return round1((wins / total) * 100);
}

/** Sunday-anchored UTC week start timestamp for consecutive-week streak calculation. */
function utcWeekStartMs(date: Date): number {
  const d = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  d.setUTCDate(d.getUTCDate() - d.getUTCDay());
  return d.getTime();
}

function effectiveTeamRating(ratings: readonly number[]): number | null {
  if (ratings.length === 0) return null;
  if (ratings.length === 1) return ratings[0]!;
  return teamRating([ratings[0]!, ratings[1]!]);
}

function summarizeMatches(
  accountId: string,
  matches: readonly PlayerRecapMatch[],
) {
  let wins = 0;
  let losses = 0;
  let scoreForSum = 0;
  let scoreAgainstSum = 0;
  let closeWins = 0;
  let closeLosses = 0;
  let oppDuprSum = 0;
  let oppDuprCount = 0;
  let underdogWins = 0;
  let underdogLosses = 0;
  let expectedWinSum = 0;
  let ratedActualWins = 0;
  let ratedMatchesCount = 0;
  let longestWinStreak = 0;
  let runningWinStreak = 0;
  const results: ("W" | "L")[] = [];
  const gamesByDay = new Map<string, number>();
  const partnerMap = new Map<
    string,
    { accountId: string; username: string; name: string; wins: number; losses: number }
  >();

  for (const match of matches) {
    const ownScore = match.playerTeam === 1 ? match.team1Score : match.team2Score;
    const oppScore = match.playerTeam === 1 ? match.team2Score : match.team1Score;
    const won = ownScore > oppScore;
    const diff = ownScore - oppScore;

    if (won) {
      wins += 1;
      runningWinStreak += 1;
      if (runningWinStreak > longestWinStreak) longestWinStreak = runningWinStreak;
    } else {
      losses += 1;
      runningWinStreak = 0;
    }

    results.push(won ? "W" : "L");
    scoreForSum += ownScore;
    scoreAgainstSum += oppScore;

    if (Math.abs(diff) <= 2) {
      if (won) closeWins += 1;
      else closeLosses += 1;
    }

    const ownRatings: number[] = [];
    const oppRatings: number[] = [];
    for (const p of match.participants) {
      if (typeof p.ratingBefore === "number" && Number.isFinite(p.ratingBefore)) {
        if (p.team === match.playerTeam) {
          ownRatings.push(p.ratingBefore);
        } else {
          oppRatings.push(p.ratingBefore);
        }
      }
    }

    if (oppRatings.length > 0) {
      const matchOppDupr =
        oppRatings.reduce((sum, r) => sum + eloToDupr(r), 0) / oppRatings.length;
      oppDuprSum += matchOppDupr;
      oppDuprCount += 1;
    }

    const ownTeamElo = effectiveTeamRating(ownRatings);
    const oppTeamElo = effectiveTeamRating(oppRatings);
    if (ownTeamElo !== null && oppTeamElo !== null) {
      expectedWinSum += expectedScore(ownTeamElo, oppTeamElo);
      if (won) ratedActualWins += 1;
      ratedMatchesCount += 1;

      if (oppTeamElo > ownTeamElo + 0.5) {
        if (won) underdogWins += 1;
        else underdogLosses += 1;
      }
    }

    const dayKey = match.completedAt.toISOString().slice(0, 10);
    gamesByDay.set(dayKey, (gamesByDay.get(dayKey) ?? 0) + 1);

    for (const p of match.participants) {
      if (!p.accountId || !p.username || p.accountId === accountId) continue;
      if (p.team !== match.playerTeam) continue;
      const existing = partnerMap.get(p.accountId);
      if (existing) {
        if (won) existing.wins += 1;
        else existing.losses += 1;
      } else {
        partnerMap.set(p.accountId, {
          accountId: p.accountId,
          username: p.username,
          name: p.name,
          wins: won ? 1 : 0,
          losses: won ? 0 : 1,
        });
      }
    }
  }

  const total = wins + losses;
  const expectedWinRate =
    ratedMatchesCount > 0 ? round1((expectedWinSum / ratedMatchesCount) * 100) : null;
  const ratedWinRate = calcWinRate(ratedActualWins, ratedMatchesCount);
  const winRateVsExpected =
    ratedWinRate !== null && expectedWinRate !== null
      ? round1(ratedWinRate - expectedWinRate)
      : null;

  const partnerRecords: TimeRangePartnerRecord[] = [...partnerMap.values()]
    .map((p) => {
      const games = p.wins + p.losses;
      return {
        accountId: p.accountId,
        username: p.username,
        name: p.name,
        wins: p.wins,
        losses: p.losses,
        games,
        winRate: calcWinRate(p.wins, games) ?? 0,
      };
    })
    .sort(
      (a, b) =>
        b.games - a.games ||
        b.winRate - a.winRate ||
        a.username.localeCompare(b.username),
    )
    .slice(0, 5);

  return {
    gamesPlayed: total,
    wins,
    losses,
    winRate: calcWinRate(wins, total),
    avgOpponentDupr: oppDuprCount > 0 ? round2(oppDuprSum / oppDuprCount) : null,
    avgScoreFor: total > 0 ? round1(scoreForSum / total) : null,
    avgScoreAgainst: total > 0 ? round1(scoreAgainstSum / total) : null,
    avgMargin: total > 0 ? round1((scoreForSum - scoreAgainstSum) / total) : null,
    underdogWins,
    underdogLosses,
    underdogWinRate: calcWinRate(underdogWins, underdogWins + underdogLosses),
    expectedWinRate,
    ratedWinRate,
    winRateVsExpected,
    closeWins,
    closeLosses,
    closeWinRate: calcWinRate(closeWins, closeWins + closeLosses),
    longestWinStreak,
    mostGamesInDay: gamesByDay.size > 0 ? Math.max(...gamesByDay.values()) : 0,
    recentResults: results.slice(-10),
    partnerRecords,
  };
}

/**
 * Computes multi-timeframe (7d, 30d, 90d, all) stats snapshots for the Personal Stats Dashboard,
 * focusing on progress signals: win rate, opponent strength, score margin, underdog record,
 * performance vs. Elo expectation, close games, consistency, and recent form.
 */
export function computePersonalStatsDashboard({
  accountId,
  history,
  matches,
  startingRating,
  now = new Date(),
}: {
  readonly accountId: string;
  readonly history: readonly PlayerSessionHistoryRecord[];
  readonly matches: readonly PlayerRecapMatch[];
  readonly startingRating: number;
  readonly now?: Date;
}): PersonalStatsDashboardData {
  const sortedHistory = [...history].sort(
    (a, b) => a.startedAt.getTime() - b.startedAt.getTime(),
  );
  const sortedMatches = [...matches].sort(
    (a, b) =>
      a.completedAt.getTime() - b.completedAt.getTime() ||
      a.matchId.localeCompare(b.matchId),
  );
  const nowMs = now.getTime();

  // Compute current consecutive active-week streak across history up to `now`
  const activeWeeks = new Set<number>();
  for (const s of sortedHistory) {
    if (s.startedAt.getTime() <= nowMs) {
      activeWeeks.add(utcWeekStartMs(s.startedAt));
    }
  }
  const currentWeekMs = utcWeekStartMs(now);
  let activeWeekStreak = 0;
  let cursorWeek = activeWeeks.has(currentWeekMs)
    ? currentWeekMs
    : activeWeeks.has(currentWeekMs - WEEK_MS)
      ? currentWeekMs - WEEK_MS
      : null;
  while (cursorWeek !== null && activeWeeks.has(cursorWeek)) {
    activeWeekStreak += 1;
    cursorWeek -= WEEK_MS;
  }

  const buildRange = (range: StatsTimeRange): StatsRangeSnapshot => {
    const startMs =
      range === "all" ? -Infinity : nowMs - RANGE_DAYS[range] * DAY_MS;
    const prevStartMs =
      range === "all" ? null : startMs - RANGE_DAYS[range] * DAY_MS;

    const windowMatches = sortedMatches.filter(
      (m) => m.completedAt.getTime() >= startMs && m.completedAt.getTime() <= nowMs,
    );
    const prevWindowMatches =
      prevStartMs === null
        ? []
        : sortedMatches.filter(
            (m) => m.completedAt.getTime() >= prevStartMs && m.completedAt.getTime() < startMs,
          );

    const windowHistory = sortedHistory.filter(
      (s) => s.startedAt.getTime() >= startMs && s.startedAt.getTime() <= nowMs,
    );
    const priorHistory = sortedHistory.filter((s) => s.startedAt.getTime() < startMs);

    const current = summarizeMatches(accountId, windowMatches);
    const hasPriorWindow = prevWindowMatches.length > 0;
    const canSplitWindow = !hasPriorWindow && range !== "all" && windowMatches.length >= 2;
    const splitIndex = Math.floor(windowMatches.length / 2);

    const trendBaseline = hasPriorWindow
      ? summarizeMatches(accountId, prevWindowMatches)
      : canSplitWindow
        ? summarizeMatches(accountId, windowMatches.slice(0, splitIndex))
        : null;
    const trendCurrent = hasPriorWindow
      ? current
      : canSplitWindow
        ? summarizeMatches(accountId, windowMatches.slice(splitIndex))
        : null;

    // Fallback to session history win/loss totals if match-level rows are unavailable (e.g. legacy/partial data)
    const sessionWins = windowHistory.reduce((acc, s) => acc + s.wins, 0);
    const sessionLosses = windowHistory.reduce((acc, s) => acc + s.losses, 0);
    const sessionGames = sessionWins + sessionLosses;
    const useSessionTotals = current.gamesPlayed === 0 && sessionGames > 0;

    const gamesPlayed = useSessionTotals ? sessionGames : current.gamesPlayed;
    const wins = useSessionTotals ? sessionWins : current.wins;
    const losses = useSessionTotals ? sessionLosses : current.losses;
    const winRate = useSessionTotals ? calcWinRate(sessionWins, sessionGames) : current.winRate;

    const effectiveWinRateForTrend = useSessionTotals ? winRate : (trendCurrent?.winRate ?? null);
    const winRateTrend =
      effectiveWinRateForTrend !== null &&
      trendBaseline?.winRate !== null &&
      trendBaseline?.winRate !== undefined
        ? round1(effectiveWinRateForTrend - trendBaseline.winRate)
        : null;
    const avgOpponentDuprTrend =
      trendCurrent?.avgOpponentDupr !== null &&
      trendCurrent?.avgOpponentDupr !== undefined &&
      trendBaseline?.avgOpponentDupr !== null &&
      trendBaseline?.avgOpponentDupr !== undefined
        ? round2(trendCurrent.avgOpponentDupr - trendBaseline.avgOpponentDupr)
        : null;
    const avgMarginTrend =
      trendCurrent?.avgMargin !== null &&
      trendCurrent?.avgMargin !== undefined &&
      trendBaseline?.avgMargin !== null &&
      trendBaseline?.avgMargin !== undefined
        ? round1(trendCurrent.avgMargin - trendBaseline.avgMargin)
        : null;

    // Rating delta, peak, and best single-session gain inside this window
    let ratingDeltaDupr: number | null = null;
    let peakElo: number | null = null;
    let bestSessionGainDupr: number | null = null;

    if (windowHistory.length > 0) {
      const baselineElo =
        priorHistory.length > 0 ? priorHistory[priorHistory.length - 1]!.rating : startingRating;
      const latestElo = windowHistory[windowHistory.length - 1]!.rating;
      ratingDeltaDupr = round3(eloToDupr(latestElo) - eloToDupr(baselineElo));

      let prevElo = baselineElo;
      for (const s of windowHistory) {
        if (peakElo === null || s.rating > peakElo) peakElo = s.rating;
        const delta = round3(eloToDupr(s.rating) - eloToDupr(prevElo));
        if (delta > 0 && (bestSessionGainDupr === null || delta > bestSessionGainDupr)) {
          bestSessionGainDupr = delta;
        }
        prevElo = s.rating;
      }
    }

    return {
      range,
      gamesPlayed,
      sessionsPlayed: new Set(windowHistory.map((s) => s.sessionId)).size,
      activeWeekStreak,
      wins,
      losses,
      winRate,
      winRateTrend,
      avgOpponentDupr: current.avgOpponentDupr,
      avgOpponentDuprTrend,
      avgScoreFor: current.avgScoreFor,
      avgScoreAgainst: current.avgScoreAgainst,
      avgMargin: current.avgMargin,
      avgMarginTrend,
      underdogWins: current.underdogWins,
      underdogLosses: current.underdogLosses,
      underdogWinRate: current.underdogWinRate,
      expectedWinRate: current.expectedWinRate,
      ratedWinRate: current.ratedWinRate,
      winRateVsExpected: current.winRateVsExpected,
      closeWins: current.closeWins,
      closeLosses: current.closeLosses,
      closeWinRate: current.closeWinRate,
      longestWinStreak: current.longestWinStreak,
      mostGamesInDay: current.mostGamesInDay,
      recentResults: current.recentResults,
      ratingDeltaDupr,
      peakDupr: peakElo !== null ? eloToDupr(peakElo) : null,
      bestSessionGainDupr,
      partnerRecords: current.partnerRecords,
    };
  };

  const ranges: Record<StatsTimeRange, StatsRangeSnapshot> = {
    "7d": buildRange("7d"),
    "30d": buildRange("30d"),
    "90d": buildRange("90d"),
    all: buildRange("all"),
  };

  const defaultRange: StatsTimeRange =
    ranges["30d"].gamesPlayed > 0
      ? "30d"
      : ranges["90d"].gamesPlayed > 0
        ? "90d"
        : "all";

  const recentGames: RecentGameResult[] = sortedMatches
    .filter((m) => m.completedAt.getTime() <= nowMs)
    .slice(-8)
    .reverse()
    .map((match) => {
      const ownScore = match.playerTeam === 1 ? match.team1Score : match.team2Score;
      const oppScore = match.playerTeam === 1 ? match.team2Score : match.team1Score;
      const opponents = match.participants
        .filter((p) => p.team !== match.playerTeam)
        .map((p) => p.name.trim())
        .filter(Boolean);
      const partner =
        match.participants
          .find((p) => p.team === match.playerTeam && p.accountId !== accountId)
          ?.name.trim() || null;

      return {
        matchId: match.matchId,
        completedAt: match.completedAt,
        won: ownScore > oppScore,
        ownScore,
        oppScore,
        opponents,
        partner,
      };
    });

  return { defaultRange, ranges, recentGames };
}
