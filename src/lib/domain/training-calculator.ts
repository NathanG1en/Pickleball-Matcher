import type { ChallengeTrackingFormat } from "@/lib/domain/types";

/**
 * Calculates the canonical single numeric metric value from primary and optional secondary scores.
 */
export function calculateMetricValue(
  trackingFormat: ChallengeTrackingFormat,
  scorePrimary: number,
  scoreSecondary?: number | null,
): number {
  if (trackingFormat === "accuracy") {
    if (scoreSecondary === undefined || scoreSecondary === null || scoreSecondary <= 0) {
      return Math.max(0, Math.min(100, scorePrimary));
    }
    const ratio = Math.max(0, Math.min(1, scorePrimary / scoreSecondary));
    return Math.round(ratio * 1000) / 10; // e.g. 75.5%
  }
  return scorePrimary;
}

/**
 * Determines whether candidateMetric represents an improvement over baselineMetric.
 */
export function isBetterMetric(
  candidateMetric: number,
  baselineMetric: number,
  higherIsBetter: boolean = true,
): boolean {
  if (higherIsBetter) {
    return candidateMetric > baselineMetric;
  }
  return candidateMetric < baselineMetric;
}

/**
 * Formats a unit string with basic singular/plural handling for a numeric value.
 */
export function formatUnitForValue(value: number, unit: string): string {
  const trimmed = unit.trim();
  if (!trimmed) return "";
  if (Math.abs(value) === 1 && trimmed.endsWith("s") && trimmed.length > 1) {
    return trimmed.slice(0, -1);
  }
  return trimmed;
}

/**
 * Formats a metric for user display based on its tracking format and units.
 */
export function formatMetricDisplay({
  trackingFormat,
  metricValue,
  scoreUnit,
  scorePrimary,
  scoreSecondary,
}: {
  trackingFormat: ChallengeTrackingFormat;
  metricValue: number;
  scoreUnit: string;
  scorePrimary?: number | null;
  scoreSecondary?: number | null;
}): string {
  if (trackingFormat === "accuracy") {
    if (scorePrimary !== undefined && scorePrimary !== null && scoreSecondary) {
      return `${scorePrimary}/${scoreSecondary} (${metricValue}%)`;
    }
    return `${metricValue}%`;
  }
  if (trackingFormat === "timed") {
    return `${metricValue}s`;
  }
  if (trackingFormat === "wins") {
    const val = scorePrimary ?? metricValue;
    const unit = formatUnitForValue(val, scoreUnit || "wins");
    return `${val} ${unit}`;
  }
  const val = scorePrimary ?? metricValue;
  return `${val} ${formatUnitForValue(val, scoreUnit)}`;
}

/**
 * Formats a drill's target benchmark congruently with how its results are recorded.
 */
export function formatTargetDisplay({
  trackingFormat,
  target,
  scoreUnit,
}: {
  trackingFormat: ChallengeTrackingFormat;
  target: number;
  scoreUnit: string;
}): string {
  if (trackingFormat === "accuracy") {
    return `${target}%`;
  }
  if (trackingFormat === "timed") {
    return `${target}s`;
  }
  if (trackingFormat === "wins") {
    return `${target} ${formatUnitForValue(target, scoreUnit || "wins")}`;
  }
  return `${target} ${formatUnitForValue(target, scoreUnit)}`;
}

/**
 * Splits a numeric metric or target into its primary display value and optional unit label
 * for large-numeral stat tiles (e.g. "20" + "rallies", "80%" + "", "27.8s" + "").
 */
export function splitMetricParts({
  trackingFormat,
  metricValue,
  scoreUnit,
  scorePrimary,
}: {
  trackingFormat: ChallengeTrackingFormat;
  metricValue: number;
  scoreUnit: string;
  scorePrimary?: number | null;
}): { value: string; unit: string } {
  if (trackingFormat === "accuracy") {
    return { value: `${metricValue}%`, unit: "" };
  }
  if (trackingFormat === "timed") {
    return { value: `${metricValue}s`, unit: "" };
  }
  if (trackingFormat === "wins") {
    const val = scorePrimary ?? metricValue;
    return { value: String(val), unit: formatUnitForValue(val, scoreUnit || "wins") };
  }
  const val = scorePrimary ?? metricValue;
  return { value: String(val), unit: formatUnitForValue(val, scoreUnit) };
}

/**
 * Formats a compact attempt chip value without trailing unit words (e.g. "24", "80%", "27.8s").
 */
export function formatCompactAttemptValue({
  trackingFormat,
  metricValue,
  scorePrimary,
}: {
  trackingFormat: ChallengeTrackingFormat;
  metricValue: number;
  scorePrimary?: number | null;
}): string {
  if (trackingFormat === "accuracy") {
    return `${metricValue}%`;
  }
  if (trackingFormat === "timed") {
    return `${metricValue}s`;
  }
  return String(scorePrimary ?? metricValue);
}

/**
 * Returns true when an attempt's metric meets or exceeds the drill's target benchmark.
 */
export function didHitTarget(
  metricValue: number,
  target: number | null | undefined,
  higherIsBetter: boolean = true,
): boolean {
  if (target == null) return false;
  return higherIsBetter ? metricValue >= target : metricValue <= target;
}

const YOUTUBE_HOSTS = new Set([
  "youtube.com",
  "www.youtube.com",
  "m.youtube.com",
  "youtu.be",
]);

/**
 * Returns the trimmed URL when it is a safe https YouTube link, otherwise null.
 */
export function getSafeYouTubeUrl(url?: string | null): string | null {
  if (!url) return null;
  const trimmed = url.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "https:") return null;
    if (!YOUTUBE_HOSTS.has(parsed.hostname.toLowerCase())) return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

/**
 * Calculates improvement and participation points for gamified progress.
 * Focuses on consistency and personal improvement rather than raw skill ratings.
 */
export function calculateAttemptPoints({
  isPersonalBest,
  metTargetBenchmark,
  isFirstAttemptToday,
}: {
  isPersonalBest: boolean;
  metTargetBenchmark: boolean;
  isFirstAttemptToday: boolean;
}): number {
  let points = 10; // Base participation XP
  if (isFirstAttemptToday) {
    points += 5; // Daily consistency bonus
  }
  if (metTargetBenchmark) {
    points += 15; // Hit target benchmark bonus
  }
  if (isPersonalBest) {
    points += 25; // PB smash bonus
  }
  return points;
}

/**
 * Calculates total all-time practice points from summary counts (shared by Postgres & in-memory repos).
 */
export function calculateTotalPracticePoints({
  totalCompleted,
  totalDaysPracticed,
  personalBestsCount,
}: {
  totalCompleted: number;
  totalDaysPracticed: number;
  personalBestsCount: number;
}): number {
  return totalCompleted * 10 + totalDaysPracticed * 5 + personalBestsCount * 25;
}

export interface WeeklyDrillBonusSummary {
  readonly hitTarget: boolean;
  readonly hitPb: boolean;
}

/**
 * Calculates XP earned and bonuses hit per challenge within a set of weekly plan results, using the
 * existing attempt formula (+10 base, +5 first attempt of day, +15 target hit, +25 PB).
 */
export function calculateWeeklyDrillXp({
  planResults,
  targetsByChallenge,
  higherIsBetterByChallenge,
  personalBests,
}: {
  readonly planResults: readonly {
    readonly challengeId: string;
    readonly metricValue: number;
    readonly recordedAt: Date;
  }[];
  readonly targetsByChallenge: ReadonlyMap<string, number | null>;
  readonly higherIsBetterByChallenge: ReadonlyMap<string, boolean>;
  readonly personalBests: ReadonlyMap<string, number>;
}): {
  readonly byChallenge: Record<string, number>;
  readonly bonusesByChallenge: Record<string, WeeklyDrillBonusSummary>;
  readonly totalXp: number;
} {
  const sorted = [...planResults].sort(
    (a, b) => a.recordedAt.getTime() - b.recordedAt.getTime(),
  );
  const seenDays = new Set<string>();
  const awardedPb = new Set<string>();
  const byChallenge: Record<string, number> = {};
  const bonusesByChallenge: Record<string, { hitTarget: boolean; hitPb: boolean }> = {};
  let totalXp = 0;

  for (const r of sorted) {
    const d = r.recordedAt;
    const dayKey = `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
    const isFirstAttemptToday = !seenDays.has(dayKey);
    seenDays.add(dayKey);

    const target = targetsByChallenge.get(r.challengeId);
    const higherIsBetter = higherIsBetterByChallenge.get(r.challengeId) ?? true;
    const metTargetBenchmark = didHitTarget(r.metricValue, target, higherIsBetter);

    const pb = personalBests.get(r.challengeId);
    const isPersonalBest =
      pb !== undefined &&
      !awardedPb.has(r.challengeId) &&
      Math.abs(r.metricValue - pb) < 0.001;
    if (isPersonalBest) {
      awardedPb.add(r.challengeId);
    }

    const pts = calculateAttemptPoints({
      isPersonalBest,
      metTargetBenchmark,
      isFirstAttemptToday,
    });
    byChallenge[r.challengeId] = (byChallenge[r.challengeId] ?? 0) + pts;
    const prevBonus = bonusesByChallenge[r.challengeId] ?? { hitTarget: false, hitPb: false };
    bonusesByChallenge[r.challengeId] = {
      hitTarget: prevBonus.hitTarget || metTargetBenchmark,
      hitPb: prevBonus.hitPb || isPersonalBest,
    };
    totalXp += pts;
  }

  return { byChallenge, bonusesByChallenge, totalXp };
}

/**
 * Calculates the Sunday date starting the week for a given (year, weekNumber).
 */
export function getSundayFromYearWeek(year: number, weekNumber: number): Date {
  const targetDate = new Date(year, 0, 1 + (weekNumber - 1) * 7);
  const sunday = new Date(targetDate);
  sunday.setHours(0, 0, 0, 0);
  sunday.setDate(sunday.getDate() - sunday.getDay());
  return sunday;
}

/**
 * Returns the [start, end) instant range covered by a Sunday-start training week.
 * Use this instead of database week functions (which use Monday-start ISO weeks)
 * so stored results line up with the weeks shown in the app.
 */
export function getWeekRange(year: number, weekNumber: number): { start: Date; end: Date } {
  const start = getSundayFromYearWeek(year, weekNumber);
  const end = new Date(start);
  end.setDate(end.getDate() + 7);
  return { start, end };
}

/**
 * Calculates (year, weekNumber) from a date by normalizing to the week's Sunday first
 * so every day in the same Sunday–Saturday week maps to the same (year, weekNumber)
 * even across a calendar year boundary (e.g. Dec 27–Jan 2).
 */
export function getWeekNumberFromDate(d: Date = new Date()): { year: number; weekNumber: number } {
  const sunday = new Date(d.getFullYear(), d.getMonth(), d.getDate() - d.getDay());
  const year = sunday.getFullYear();
  const startOfYear = new Date(year, 0, 1);
  // Whole calendar days since Jan 1 (UTC math avoids DST and time-of-day drift;
  // a fractional day would push Saturdays into the following week).
  const pastDaysOfYear = Math.round(
    (Date.UTC(year, sunday.getMonth(), sunday.getDate()) - Date.UTC(year, 0, 1)) / 86400000,
  );
  const weekNumber = Math.floor((pastDaysOfYear + startOfYear.getDay()) / 7) + 1;
  return { year, weekNumber };
}

/**
 * Formats a week for user display as "Nov 22, 2026" or "Nov 22".
 */
export function formatWeekOf(year: number, weekNumber: number, includeYear = true): string {
  const sunday = getSundayFromYearWeek(year, weekNumber);
  const monthName = sunday.toLocaleDateString("en-US", { month: "short" });
  const day = sunday.getDate();
  const currentYear = new Date().getFullYear();
  if (includeYear || year !== currentYear) {
    return `${monthName} ${day}, ${sunday.getFullYear()}`;
  }
  return `${monthName} ${day}`;
}

/**
 * Formats a compact Sunday–Saturday range for week steppers, e.g. "Dec 27 – Jan 2" or "Nov 22 – 28".
 */
export function formatWeekRangeShort(year: number, weekNumber: number): string {
  const sunday = getSundayFromYearWeek(year, weekNumber);
  const saturday = new Date(sunday);
  saturday.setDate(saturday.getDate() + 6);
  const startMonth = sunday.toLocaleDateString("en-US", { month: "short" });
  const endMonth = saturday.toLocaleDateString("en-US", { month: "short" });
  if (startMonth === endMonth) {
    return `${startMonth} ${sunday.getDate()} – ${saturday.getDate()}`;
  }
  return `${startMonth} ${sunday.getDate()} – ${endMonth} ${saturday.getDate()}`;
}

function toSundayKey(d: Date): string {
  const sunday = new Date(d.getFullYear(), d.getMonth(), d.getDate() - d.getDay());
  const y = sunday.getFullYear();
  const m = String(sunday.getMonth() + 1).padStart(2, "0");
  const day = String(sunday.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

/**
 * Counts consecutive Sunday-through-Saturday weeks with at least one logged attempt.
 * If the current week has no attempts yet, the streak stays alive if last week had activity.
 */
export function calculateWeeklyStreak(dates: readonly Date[], now: Date = new Date()): number {
  if (dates.length === 0) return 0;

  const activeWeeks = new Set(dates.map(toSundayKey));
  const cursor = new Date(now.getFullYear(), now.getMonth(), now.getDate() - now.getDay());

  if (!activeWeeks.has(toSundayKey(cursor))) {
    cursor.setDate(cursor.getDate() - 7);
    if (!activeWeeks.has(toSundayKey(cursor))) {
      return 0;
    }
  }

  let streak = 0;
  while (activeWeeks.has(toSundayKey(cursor))) {
    streak += 1;
    cursor.setDate(cursor.getDate() - 7);
  }
  return streak;
}


