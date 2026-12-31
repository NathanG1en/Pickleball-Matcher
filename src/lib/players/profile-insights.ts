import { eloToDupr } from "@/lib/domain/rating-display";
import type {
  PlayerRecapMatch,
  PlayerSessionHistoryRecord,
  PlayerSynergyRecord,
} from "@/lib/domain/types";

export interface StreakInfo {
  readonly type: "W" | "L";
  readonly count: number;
}

export interface RecentFormInsight {
  /** Most recent up to 10 games, oldest -> newest. */
  readonly results: readonly ("W" | "L")[];
  readonly currentStreak: StreakInfo | null;
  readonly longestWinStreak: number;
  readonly ratingDelta30dDupr: number | null;
}

export interface RatingMilestonesInsight {
  readonly peakDupr: number | null;
  readonly peakDate: Date | null;
  readonly bestSessionGainDupr: number | null;
  readonly bestSessionDate: Date | null;
}

export interface GameBreakdownInsight {
  readonly totalMatches: number;
  readonly clutchWins: number;
  readonly clutchLosses: number;
  readonly clutchWinRate: number | null;
  readonly avgPointDiff: number | null;
  readonly picklesDealt: number;
  readonly picklesReceived: number;
  readonly mostGamesInDay: number;
}

export interface PartnerInsight {
  readonly accountId: string;
  readonly username: string;
  readonly name: string;
  readonly matchesPlayed: number;
  readonly wins: number;
  readonly winRate: number;
  readonly synergyScore: number | null;
}

export interface RivalInsight {
  readonly accountId: string;
  readonly username: string;
  readonly name: string;
  readonly matchesPlayed: number;
  readonly wins: number;
  readonly losses: number;
  readonly winRate: number;
}

export interface FormatSplitStats {
  readonly sessions: number;
  readonly wins: number;
  readonly losses: number;
  readonly winRate: number | null;
}

export interface ActivityCadenceInsight {
  readonly sessionsThisMonth: number;
  readonly activeWeekStreak: number;
  readonly avgGamesPerSession: number | null;
  readonly regular: FormatSplitStats;
  readonly openPlay: FormatSplitStats;
}

export interface ProfileInsights {
  readonly recentForm: RecentFormInsight;
  readonly ratingMilestones: RatingMilestonesInsight;
  readonly gameBreakdown: GameBreakdownInsight;
  readonly topChemistryPartners: readonly PartnerInsight[];
  readonly mostPlayedPartners: readonly PartnerInsight[];
  readonly rivals: {
    readonly toughest: RivalInsight | null;
    readonly favorite: RivalInsight | null;
  };
  readonly cadence: ActivityCadenceInsight;
}

export interface ComputeProfileInsightsInput {
  readonly accountId: string;
  readonly history: readonly PlayerSessionHistoryRecord[];
  readonly matches: readonly PlayerRecapMatch[];
  readonly synergies: readonly PlayerSynergyRecord[];
  readonly startingRating: number;
  readonly now?: Date;
}

/** ISO-style Sunday-anchored UTC week key (e.g. "2026-04-12") for consecutive-week streak math. */
function utcWeekStartMs(date: Date): number {
  const d = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const day = d.getUTCDay();
  d.setUTCDate(d.getUTCDate() - day);
  return d.getTime();
}

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;
const DAY_30_MS = 30 * 24 * 60 * 60 * 1000;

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

/**
 * Pure computation of Player Profile insights from session history, match records,
 * and pair synergy rows. Safe to run on partial or empty datasets.
 */
export function computeProfileInsights({
  accountId,
  history,
  matches,
  synergies,
  startingRating,
  now = new Date(),
}: ComputeProfileInsightsInput): ProfileInsights {
  const sortedHistory = [...history].sort(
    (a, b) => a.startedAt.getTime() - b.startedAt.getTime(),
  );
  const sortedMatches = matches
    .filter((m) => m.rated)
    .sort(
      (a, b) =>
        a.completedAt.getTime() - b.completedAt.getTime() ||
        a.matchId.localeCompare(b.matchId),
    );

  // --- Rating milestones & 30-day delta from session history ---
  let peakElo: number | null = null;
  let peakDate: Date | null = null;
  let bestSessionGainDupr: number | null = null;
  let bestSessionDate: Date | null = null;
  let prevElo = startingRating;

  for (const session of sortedHistory) {
    if (peakElo === null || session.rating > peakElo) {
      peakElo = session.rating;
      peakDate = session.startedAt;
    }
    const deltaDupr = round3(eloToDupr(session.rating) - eloToDupr(prevElo));
    if (deltaDupr > 0 && (bestSessionGainDupr === null || deltaDupr > bestSessionGainDupr)) {
      bestSessionGainDupr = deltaDupr;
      bestSessionDate = session.startedAt;
    }
    prevElo = session.rating;
  }

  const cutoff30d = now.getTime() - DAY_30_MS;
  let ratingDelta30dDupr: number | null = null;
  const recentSessions = sortedHistory.filter((s) => s.startedAt.getTime() >= cutoff30d);
  if (recentSessions.length > 0) {
    const priorSessions = sortedHistory.filter((s) => s.startedAt.getTime() < cutoff30d);
    const baselineElo =
      priorSessions.length > 0 ? priorSessions[priorSessions.length - 1]!.rating : startingRating;
    const latestElo = recentSessions[recentSessions.length - 1]!.rating;
    ratingDelta30dDupr = round3(eloToDupr(latestElo) - eloToDupr(baselineElo));
  }

  // --- Recent form, streaks, clutch games, point diff, pickles, partners & rivals ---
  const results: ("W" | "L")[] = [];
  let longestWinStreak = 0;
  let runningWinStreak = 0;
  let clutchWins = 0;
  let clutchLosses = 0;
  let pointDiffSum = 0;
  let picklesDealt = 0;
  let picklesReceived = 0;
  const gamesByDay = new Map<string, number>();

  interface AccStats {
    accountId: string;
    username: string;
    name: string;
    matchesPlayed: number;
    wins: number;
  }
  const partnerMap = new Map<string, AccStats>();
  const opponentMap = new Map<string, AccStats>();

  for (const match of sortedMatches) {
    const ownScore = match.playerTeam === 1 ? match.team1Score : match.team2Score;
    const oppScore = match.playerTeam === 1 ? match.team2Score : match.team1Score;
    const won = ownScore > oppScore;
    const diff = ownScore - oppScore;

    results.push(won ? "W" : "L");
    pointDiffSum += diff;

    if (won) {
      runningWinStreak += 1;
      if (runningWinStreak > longestWinStreak) longestWinStreak = runningWinStreak;
    } else {
      runningWinStreak = 0;
    }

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
      const targetMap = p.team === match.playerTeam ? partnerMap : opponentMap;
      const existing = targetMap.get(p.accountId);
      if (existing) {
        existing.matchesPlayed += 1;
        if (won) existing.wins += 1;
      } else {
        targetMap.set(p.accountId, {
          accountId: p.accountId,
          username: p.username,
          name: p.name,
          matchesPlayed: 1,
          wins: won ? 1 : 0,
        });
      }
    }
  }

  let currentStreak: StreakInfo | null = null;
  if (results.length > 0) {
    const last = results[results.length - 1]!;
    let count = 0;
    for (let i = results.length - 1; i >= 0 && results[i] === last; i -= 1) {
      count += 1;
    }
    currentStreak = { type: last, count };
  }

  const mostGamesInDay = gamesByDay.size > 0 ? Math.max(...gamesByDay.values()) : 0;
  const totalMatches = sortedMatches.length;
  const clutchTotal = clutchWins + clutchLosses;

  // Map pair synergy by partner account id
  const synergyByPartner = new Map<string, PlayerSynergyRecord>();
  for (const syn of synergies) {
    const otherId =
      syn.accountId1 === accountId
        ? syn.accountId2
        : syn.accountId2 === accountId
          ? syn.accountId1
          : null;
    if (otherId) synergyByPartner.set(otherId, syn);
  }

  const partnerList: PartnerInsight[] = [...partnerMap.values()].map((p) => {
    const syn = synergyByPartner.get(p.accountId);
    const matchesPlayed = syn ? Math.max(syn.matchesPlayed, p.matchesPlayed) : p.matchesPlayed;
    const wins = syn ? Math.max(syn.wins, p.wins) : p.wins;
    return {
      accountId: p.accountId,
      username: p.username,
      name: p.name,
      matchesPlayed,
      wins,
      winRate: calcWinRate(wins, matchesPlayed) ?? 0,
      synergyScore: syn ? syn.synergyScore : null,
    };
  });

  const topChemistryPartners = [...partnerList]
    .filter((p) => p.synergyScore !== null)
    .sort(
      (a, b) =>
        (b.synergyScore ?? -Infinity) - (a.synergyScore ?? -Infinity) ||
        b.matchesPlayed - a.matchesPlayed ||
        a.username.localeCompare(b.username),
    )
    .slice(0, 5);

  const mostPlayedPartners = [...partnerList]
    .sort(
      (a, b) =>
        b.matchesPlayed - a.matchesPlayed ||
        b.winRate - a.winRate ||
        a.username.localeCompare(b.username),
    )
    .slice(0, 5);

  const eligibleRivals: RivalInsight[] = [...opponentMap.values()]
    .filter((o) => o.matchesPlayed >= 2)
    .map((o) => ({
      accountId: o.accountId,
      username: o.username,
      name: o.name,
      matchesPlayed: o.matchesPlayed,
      wins: o.wins,
      losses: o.matchesPlayed - o.wins,
      winRate: calcWinRate(o.wins, o.matchesPlayed) ?? 0,
    }));

  const toughest =
    eligibleRivals.length > 0
      ? [...eligibleRivals].sort(
          (a, b) =>
            a.winRate - b.winRate ||
            b.losses - a.losses ||
            b.matchesPlayed - a.matchesPlayed ||
            a.username.localeCompare(b.username),
        )[0]!
      : null;

  const favoriteCandidates = eligibleRivals.filter((r) => r.accountId !== toughest?.accountId);
  const favorite =
    favoriteCandidates.length > 0
      ? [...favoriteCandidates].sort(
          (a, b) =>
            b.winRate - a.winRate ||
            b.wins - a.wins ||
            b.matchesPlayed - a.matchesPlayed ||
            a.username.localeCompare(b.username),
        )[0]!
      : null;

  // --- Activity cadence & format split ---
  const nowYear = now.getUTCFullYear();
  const nowMonth = now.getUTCMonth();
  let sessionsThisMonth = 0;
  let totalSessionGames = 0;
  let regSessions = 0;
  let regWins = 0;
  let regLosses = 0;
  let opSessions = 0;
  let opWins = 0;
  let opLosses = 0;
  const activeWeeks = new Set<number>();

  for (const s of sortedHistory) {
    if (s.startedAt.getUTCFullYear() === nowYear && s.startedAt.getUTCMonth() === nowMonth) {
      sessionsThisMonth += 1;
    }
    totalSessionGames += s.wins + s.losses;
    activeWeeks.add(utcWeekStartMs(s.startedAt));

    if (s.type === "open_play") {
      opSessions += 1;
      opWins += s.wins;
      opLosses += s.losses;
    } else {
      regSessions += 1;
      regWins += s.wins;
      regLosses += s.losses;
    }
  }

  // Active weekly streak: count consecutive weeks going backward from this week (or last week if none yet this week)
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

  return {
    recentForm: {
      results: results.slice(-10),
      currentStreak,
      longestWinStreak,
      ratingDelta30dDupr,
    },
    ratingMilestones: {
      peakDupr: peakElo !== null ? eloToDupr(peakElo) : null,
      peakDate,
      bestSessionGainDupr,
      bestSessionDate,
    },
    gameBreakdown: {
      totalMatches,
      clutchWins,
      clutchLosses,
      clutchWinRate: calcWinRate(clutchWins, clutchTotal),
      avgPointDiff: totalMatches > 0 ? round1(pointDiffSum / totalMatches) : null,
      picklesDealt,
      picklesReceived,
      mostGamesInDay,
    },
    topChemistryPartners,
    mostPlayedPartners,
    rivals: {
      toughest,
      favorite,
    },
    cadence: {
      sessionsThisMonth,
      activeWeekStreak,
      avgGamesPerSession:
        sortedHistory.length > 0 ? round1(totalSessionGames / sortedHistory.length) : null,
      regular: {
        sessions: regSessions,
        wins: regWins,
        losses: regLosses,
        winRate: calcWinRate(regWins, regWins + regLosses),
      },
      openPlay: {
        sessions: opSessions,
        wins: opWins,
        losses: opLosses,
        winRate: calcWinRate(opWins, opWins + opLosses),
      },
    },
  };
}
