import type { ChallengeSkillCategory, ChallengeTemplateRecord, TrainingResultRecord } from "@/lib/domain/types";
import { calendarDaysBetween } from "@/lib/domain/training-history";

/** Skills shown on the practice profile, in hexagon order (soft-game skills sit next to each other). */
export const PRACTICE_SKILLS: readonly { readonly key: ChallengeSkillCategory; readonly label: string }[] = [
  { key: "dinking", label: "Dinking" },
  { key: "third_shot", label: "Third Shot" },
  { key: "resets", label: "Resets" },
  { key: "volleys", label: "Volleys" },
  { key: "serving", label: "Serving" },
  { key: "strategy", label: "Strategy" },
];

export const PRACTICE_PROFILE_WINDOW_DAYS = 30;

export type SkillTrend = "pr" | "up" | "steady" | "down" | null;

export interface PracticeSkillScore {
  readonly key: ChallengeSkillCategory;
  readonly label: string;
  /** Number of logged drill attempts in the window (all drill types count). */
  readonly attempts: number;
  /** Distinct drills logged in the window. */
  readonly drillsTried: number;
  /** 0–1 practice balance relative to the player's most-practiced skill in the window. */
  readonly balanceRatio: number;
  /** Personal trend across numeric drills with 2+ attempts in the window. Null when not enough data. */
  readonly trend: SkillTrend;
}

export interface PracticeProfile {
  readonly skills: readonly PracticeSkillScore[];
  /** Number of skills with at least 1 logged drill in the window. */
  readonly practicedCount: number;
  /** Highest attempt count among the 6 skills in the window. */
  readonly maxAttempts: number;
  /** Skill with the most attempts in the window (null when none logged). */
  readonly mostPracticed: PracticeSkillScore | null;
  /** Skill with the fewest attempts in the window (only meaningful when all 6 have >= 1 attempt). */
  readonly leastPracticed: PracticeSkillScore | null;
  readonly daysSinceLastPractice: number | null;
}

/** True when a drill produces a numeric personal result suitable for trend/PR tracking. */
export function isTrendableDrill(challenge: Pick<ChallengeTemplateRecord, "trackingFormat">): boolean {
  return challenge.trackingFormat !== "wins" && challenge.trackingFormat !== "completion";
}

function computeDrillTrend(
  entries: readonly TrainingResultRecord[],
  higherIsBetter: boolean,
): SkillTrend {
  if (entries.length < 2) return null;
  const sorted = [...entries].sort((a, b) => a.recordedAt.getTime() - b.recordedAt.getTime());
  const latest = sorted[sorted.length - 1].metricValue;
  const prior = sorted.slice(0, -1).map((r) => r.metricValue);

  const priorBest = higherIsBetter ? Math.max(...prior) : Math.min(...prior);
  const beatPriorBest = higherIsBetter ? latest > priorBest : latest < priorBest;
  if (beatPriorBest) return "pr";

  const mid = Math.floor(sorted.length / 2);
  const olderAvg = sorted.slice(0, mid).reduce((sum, r) => sum + r.metricValue, 0) / mid;
  const newerSlice = sorted.slice(mid);
  const newerAvg = newerSlice.reduce((sum, r) => sum + r.metricValue, 0) / newerSlice.length;

  const delta = higherIsBetter ? newerAvg - olderAvg : olderAvg - newerAvg;
  const baseline = Math.max(Math.abs(olderAvg), 1e-6);
  const pctChange = delta / baseline;

  if (pctChange >= 0.05) return "up";
  if (pctChange <= -0.05) return "down";
  return "steady";
}

function combineTrends(trends: readonly SkillTrend[]): SkillTrend {
  const valid = trends.filter((t): t is Exclude<SkillTrend, null> => t !== null);
  if (valid.length === 0) return null;
  if (valid.includes("pr")) return "pr";
  const ups = valid.filter((t) => t === "up").length;
  const downs = valid.filter((t) => t === "down").length;
  if (ups > downs) return "up";
  if (downs > ups) return "down";
  return "steady";
}

/**
 * Two-signal practice profile over the recent window (no drill targets):
 * - Practice balance: counts every logged drill (including win-based & completion), scaled to the top skill.
 * - Personal trend: compares a player's own recent numeric attempts (PR / improving / steady / dipping).
 */
export function computePracticeProfile({
  results,
  challenges,
  lastPracticedAt = null,
  now = new Date(),
  windowDays = PRACTICE_PROFILE_WINDOW_DAYS,
}: {
  readonly results: readonly TrainingResultRecord[];
  readonly challenges: readonly ChallengeTemplateRecord[];
  /** Most recent result of any kind, for the "last practiced" line (may be older than the window). */
  readonly lastPracticedAt?: Date | null;
  readonly now?: Date;
  readonly windowDays?: number;
}): PracticeProfile {
  const challengeById = new Map(challenges.map((c) => [c.id, c]));
  const windowStart = new Date(now);
  windowStart.setHours(0, 0, 0, 0);
  windowStart.setDate(windowStart.getDate() - (windowDays - 1));

  const perSkill = new Map<
    ChallengeSkillCategory,
    { attempts: number; drills: Map<string, { challenge: ChallengeTemplateRecord; entries: TrainingResultRecord[] }> }
  >();

  for (const r of results) {
    if (r.recordedAt < windowStart) continue;
    const challenge = challengeById.get(r.challengeId);
    if (!challenge) continue;

    let bucket = perSkill.get(challenge.skillCategory);
    if (!bucket) {
      bucket = { attempts: 0, drills: new Map() };
      perSkill.set(challenge.skillCategory, bucket);
    }
    bucket.attempts += 1;

    let drillBucket = bucket.drills.get(challenge.id);
    if (!drillBucket) {
      drillBucket = { challenge, entries: [] };
      bucket.drills.set(challenge.id, drillBucket);
    }
    drillBucket.entries.push(r);
  }

  const maxAttempts = Math.max(
    0,
    ...PRACTICE_SKILLS.map(({ key }) => perSkill.get(key)?.attempts ?? 0),
  );

  const skills: PracticeSkillScore[] = PRACTICE_SKILLS.map(({ key, label }) => {
    const bucket = perSkill.get(key);
    if (!bucket || bucket.attempts === 0) {
      return { key, label, attempts: 0, drillsTried: 0, balanceRatio: 0, trend: null };
    }
    const drillTrends = [...bucket.drills.values()]
      .filter((d) => isTrendableDrill(d.challenge))
      .map((d) => computeDrillTrend(d.entries, d.challenge.higherIsBetter));

    return {
      key,
      label,
      attempts: bucket.attempts,
      drillsTried: bucket.drills.size,
      balanceRatio: maxAttempts > 0 ? bucket.attempts / maxAttempts : 0,
      trend: combineTrends(drillTrends),
    };
  });

  const practiced = skills.filter((s) => s.attempts > 0);
  const mostPracticed = practiced.length > 0
    ? practiced.reduce((high, s) => (s.attempts > high.attempts ? s : high))
    : null;
  const leastPracticed = practiced.length > 0
    ? practiced.reduce((low, s) => (s.attempts < low.attempts ? s : low))
    : null;

  return {
    skills,
    practicedCount: practiced.length,
    maxAttempts,
    mostPracticed,
    leastPracticed,
    daysSinceLastPractice: lastPracticedAt ? Math.max(0, calendarDaysBetween(lastPracticedAt, now)) : null,
  };
}

/**
 * Why a profile does or doesn't have recent practice data:
 * - "never": no drills logged at all
 * - "stale": has practiced before, but nothing in the recent window
 * - "active": at least one drill logged in the window
 */
export type PracticeProfileState = "never" | "stale" | "active";

export function getPracticeProfileState(
  profile: Pick<PracticeProfile, "practicedCount" | "daysSinceLastPractice">,
  windowDays: number = PRACTICE_PROFILE_WINDOW_DAYS,
): PracticeProfileState {
  if (profile.practicedCount > 0) return "active";
  if (profile.daysSinceLastPractice === null) return "never";
  return profile.daysSinceLastPractice >= windowDays ? "stale" : "active";
}
