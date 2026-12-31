import { eloToDupr } from "@/lib/domain/rating-display";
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
  readonly wins: number;
  readonly losses: number;
  readonly winRate: number | null;
  /** Change in win rate percentage points vs. the immediately preceding window (null for "all" or no prior games). */
  readonly winRateTrend: number | null;
  readonly avgScoreFor: number | null;
  readonly avgScoreAgainst: number | null;
  readonly avgMargin: number | null;
  /** Change in average score margin vs. the immediately preceding window. */
  readonly avgMarginTrend: number | null;
  readonly clutchWins: number;
  readonly clutchLosses: number;
  readonly clutchWinRate: number | null;
  readonly picklesDealt: number;
  readonly picklesReceived: number;
  readonly longestWinStreak: number;
  readonly mostGamesInDay: number;
  readonly recentResults: readonly ("W" | "L")[];
  readonly ratingDeltaDupr: number | null;
  readonly peakDupr: number | null;
  readonly bestSessionGainDupr: number | null;
  readonly partnerRecords: readonly TimeRangePartnerRecord[];
}

export interface PersonalStatsDashboardData {
  readonly defaultRange: StatsTimeRange;
  readonly ranges: Record<StatsTimeRange, StatsRangeSnapshot>;
}

const DAY_MS = 24 * 60 * 60 * 1000;

const RANGE_DAYS: Record<Exclude<StatsTimeRange, "all">, number> = {
  "7d": 7,
  "30d": 30,
  "90d": 90,
};

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

function round3(value: number): number {
  return Math.round(value * 1000) / 1000;
}

function calcWinRate(wins: number, total: number): number | null {
  if (total <= 0) return null;
  return round1((wins / total) * 100);
}

function summarizeMatches(
  accountId: string,
  matches: readonly PlayerRecapMatch[],
) {
  let wins = 0;
  let losses = 0;
  let scoreForSum = 0;
  let scoreAgainstSum = 0;
  let clutchWins = 0;
  let clutchLosses = 0;
  let picklesDealt = 0;
  let picklesReceived = 0;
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
      if (won) clutchWins += 1;
      else clutchLosses += 1;
    }

    if (ownScore === 11 && oppScore === 0) picklesDealt += 1;
    if (ownScore === 0 && oppScore === 11) picklesReceived += 1;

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
    avgScoreFor: total > 0 ? round1(scoreForSum / total) : null,
    avgScoreAgainst: total > 0 ? round1(scoreAgainstSum / total) : null,
    avgMargin: total > 0 ? round1((scoreForSum - scoreAgainstSum) / total) : null,
    clutchWins,
    clutchLosses,
    clutchWinRate: calcWinRate(clutchWins, clutchWins + clutchLosses),
    picklesDealt,
    picklesReceived,
    longestWinStreak,
    mostGamesInDay: gamesByDay.size > 0 ? Math.max(...gamesByDay.values()) : 0,
    recentResults: results.slice(-10),
    partnerRecords,
  };
}

/**
 * Computes multi-timeframe (7d, 30d, 90d, all) stats snapshots for the Personal Stats Dashboard,
 * including win rate, games played, partner records, score margins, and period-over-period trends.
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
    const previous =
      prevWindowMatches.length > 0 ? summarizeMatches(accountId, prevWindowMatches) : null;

    // Fallback to session history win/loss totals if match-level rows are unavailable (e.g. legacy/partial data)
    const sessionWins = windowHistory.reduce((acc, s) => acc + s.wins, 0);
    const sessionLosses = windowHistory.reduce((acc, s) => acc + s.losses, 0);
    const sessionGames = sessionWins + sessionLosses;
    const useSessionTotals = current.gamesPlayed === 0 && sessionGames > 0;

    const gamesPlayed = useSessionTotals ? sessionGames : current.gamesPlayed;
    const wins = useSessionTotals ? sessionWins : current.wins;
    const losses = useSessionTotals ? sessionLosses : current.losses;
    const winRate = useSessionTotals ? calcWinRate(sessionWins, sessionGames) : current.winRate;

    const winRateTrend =
      winRate !== null && previous?.winRate !== null && previous?.winRate !== undefined
        ? round1(winRate - previous.winRate)
        : null;
    const avgMarginTrend =
      current.avgMargin !== null && previous?.avgMargin !== null && previous?.avgMargin !== undefined
        ? round1(current.avgMargin - previous.avgMargin)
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
      wins,
      losses,
      winRate,
      winRateTrend,
      avgScoreFor: current.avgScoreFor,
      avgScoreAgainst: current.avgScoreAgainst,
      avgMargin: current.avgMargin,
      avgMarginTrend,
      clutchWins: current.clutchWins,
      clutchLosses: current.clutchLosses,
      clutchWinRate: current.clutchWinRate,
      picklesDealt: current.picklesDealt,
      picklesReceived: current.picklesReceived,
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

  return { defaultRange, ranges };
}
