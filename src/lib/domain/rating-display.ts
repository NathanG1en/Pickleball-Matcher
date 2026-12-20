import type { StartedRoundRecord } from "@/lib/domain/types";

export const DUPR_BASE_ELO = 1000;
export const DUPR_BASE_RATING = 3.5;
export const ELO_PER_DUPR = 400;

export const DUPR_MIN = 2.0;
export const DUPR_MAX = 8.0;

export const DUPR_PRESETS = [2.0, 2.5, 3.0, 3.5, 4.0, 4.5] as const;

export interface SkillTier {
  readonly id: string;
  readonly name: string;
  readonly minDupr: number;
  readonly maxDupr: number;
  readonly range: string;
  readonly description: string;
  readonly shortDescription: string;
  readonly defaultPreset?: number;
}

export const SKILL_TIERS: readonly SkillTier[] = [
  {
    id: "beginner",
    name: "Beginner",
    minDupr: 2.0,
    maxDupr: 2.499,
    range: "2.000 - 2.499",
    description: "At this level, players have a basic idea of the game and are working on building basic skills.",
    shortDescription: "Learning rules, scoring & basic rallies",
    defaultPreset: 2.0,
  },
  {
    id: "advanced_beginner",
    name: "Advanced Beginner",
    minDupr: 2.5,
    maxDupr: 2.999,
    range: "2.500 - 2.999",
    description: "This group of players is more consistent and is beginning to understand how to play strategically.",
    shortDescription: "Sustaining short rallies & court basics",
    defaultPreset: 2.5,
  },
  {
    id: "intermediate",
    name: "Intermediate",
    minDupr: 3.0,
    maxDupr: 3.499,
    range: "3.000 - 3.499",
    description: "This level shows that you are consistent, that your shots are accurate, and that you play the game strategically.",
    shortDescription: "Consistent forehand & positioning",
    defaultPreset: 3.0,
  },
  {
    id: "advanced_intermediate",
    name: "Advanced Intermediate",
    minDupr: 3.5,
    maxDupr: 3.999,
    range: "3.500 - 3.999",
    description: "At this point, players have good basic skills and can think strategically. They may also be starting to play against others.",
    shortDescription: "Reliable third-shot drops & dinking",
    defaultPreset: 3.5,
  },
  {
    id: "competitive",
    name: "Competitive",
    minDupr: 4.0,
    maxDupr: 4.499,
    range: "4.000 - 4.499",
    description: "In this bracket, some people are very skilled and can do well in neighborhood and regional tournaments.",
    shortDescription: "Strong soft game, resets & strategy",
    defaultPreset: 4.0,
  },
  {
    id: "advanced_competitive",
    name: "Advanced Competitive",
    minDupr: 4.5,
    maxDupr: 4.999,
    range: "4.500 - 4.999",
    description: "At this level, players have very good skills and can do well in national events.",
    shortDescription: "High consistency, spin & tournament pace",
    defaultPreset: 4.5,
  },
  {
    id: "expert",
    name: "Expert",
    minDupr: 5.0,
    maxDupr: 5.499,
    range: "5.000 - 5.499",
    description: "At this level, the best players compete in high-level tournaments and show off amazing skills and knowledge of the game.",
    shortDescription: "Fast hands, deception & minimal errors",
  },
  {
    id: "professional",
    name: "Professional",
    minDupr: 5.5,
    maxDupr: 5.999,
    range: "5.500 - 5.999",
    description: "Top players fight at the national level, showing that they are the best and most consistent.",
    shortDescription: "Elite shotmaking & national-level play",
  },
  {
    id: "world_class",
    name: "World-Class Professional",
    minDupr: 6.0,
    maxDupr: 8.0,
    range: "6.000 - 8.000",
    description: "These players are among the best in the world and are only allowed to play professionally. They show great skill, planning, and consistency.",
    shortDescription: "Tour-level pace, power & precision",
  },
] as const;

export function eloToDupr(elo: number): number {
  const raw = DUPR_BASE_RATING + (elo - DUPR_BASE_ELO) / ELO_PER_DUPR;
  return Math.min(DUPR_MAX, Math.max(DUPR_MIN, raw));
}

export function duprToElo(dupr: number): number {
  const clamped = Math.min(DUPR_MAX, Math.max(DUPR_MIN, dupr));
  return Math.round(DUPR_BASE_ELO + (clamped - DUPR_BASE_RATING) * ELO_PER_DUPR);
}

export function formatDuprValue(dupr: number): string {
  return Number(dupr.toFixed(3)).toString();
}

export function formatDupr(elo: number): string {
  return formatDuprValue(eloToDupr(elo));
}

export function formatDuprDelta(deltaElo: number): string {
  const deltaDupr = deltaElo / ELO_PER_DUPR;
  const rounded = Number(deltaDupr.toFixed(3));
  if (rounded === 0) {
    return "+0";
  }
  const sign = rounded > 0 ? "+" : "";
  return `${sign}${rounded.toString()}`;
}

/**
 * Formats a session Elo delta as a fixed 3-decimal DUPR string (e.g. "+0.050", "-0.025", "+0.000")
 * and returns sign flags so floating-point noise near zero never renders "-0.000".
 */
export function formatSessionDuprDelta(deltaElo: number): {
  formatted: string;
  isPositive: boolean;
  isNegative: boolean;
} {
  const rawDeltaDupr = deltaElo / ELO_PER_DUPR;
  const rounded = Number(rawDeltaDupr.toFixed(3));
  const normalized = rounded === 0 ? 0 : rounded;
  return {
    formatted: `${normalized >= 0 ? "+" : ""}${normalized.toFixed(3)}`,
    isPositive: normalized > 0,
    isNegative: normalized < 0,
  };
}

/**
 * Computes the viewer's rating before their first completed rated game and after their last one
 * in a session, sorting by chronological match order (roundNumber, completedAt, courtNumber, matchId)
 * rather than relying on the raw matchPlayers array order.
 */
export function computeViewerRatingChange(
  startedRounds: readonly StartedRoundRecord[],
  viewerPlayerId: string | null | undefined,
  excludedMatchIds?: ReadonlySet<string>,
): { before: number; after: number } | null {
  if (!viewerPlayerId) return null;

  const ratedEntries: Array<{
    roundNumber: number;
    completedAtMs: number;
    courtNumber: number;
    matchId: string;
    ratingBefore: number;
    ratingAfter: number;
  }> = [];

  for (const sr of startedRounds) {
    const completedMatchesById = new Map(
      sr.matches
        .filter((m) => m.status === "completed" && !excludedMatchIds?.has(m.id))
        .map((m) => [m.id, m]),
    );

    for (const mp of sr.matchPlayers ?? []) {
      if (
        mp.playerId !== viewerPlayerId ||
        mp.ratingBefore === null ||
        mp.ratingAfter === null
      ) {
        continue;
      }
      const match = completedMatchesById.get(mp.matchId);
      if (!match) continue;
      ratedEntries.push({
        roundNumber: sr.round.roundNumber,
        completedAtMs: match.completedAt
          ? new Date(match.completedAt).getTime()
          : Number.POSITIVE_INFINITY,
        courtNumber: match.courtNumber,
        matchId: match.id,
        ratingBefore: mp.ratingBefore,
        ratingAfter: mp.ratingAfter,
      });
    }
  }

  if (ratedEntries.length === 0) return null;

  ratedEntries.sort(
    (a, b) =>
      a.roundNumber - b.roundNumber ||
      a.completedAtMs - b.completedAtMs ||
      a.courtNumber - b.courtNumber ||
      a.matchId.localeCompare(b.matchId),
  );

  return {
    before: ratedEntries[0]!.ratingBefore,
    after: ratedEntries.at(-1)!.ratingAfter,
  };
}

export function normalizeInitialRating(input: number): number {
  if (input <= DUPR_MAX) {
    return duprToElo(input);
  }
  return Math.round(input);
}

export function getSkillTier(dupr: number): SkillTier {
  const clamped = Math.min(DUPR_MAX, Math.max(DUPR_MIN, dupr));
  for (let i = SKILL_TIERS.length - 1; i >= 0; i -= 1) {
    if (clamped >= SKILL_TIERS[i].minDupr) {
      return SKILL_TIERS[i];
    }
  }
  return SKILL_TIERS[0];
}
