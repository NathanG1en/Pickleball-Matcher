import type { ChallengeSkillLevel } from "./types";

export const ALL_SKILL_LEVELS: readonly ChallengeSkillLevel[] = [
  "beginner",
  "intermediate",
  "advanced",
] as const;

export const SKILL_LEVEL_OPTIONS = [
  { key: "all", label: "All Levels" },
  { key: "beginner", label: "Beginner" },
  { key: "intermediate", label: "Intermediate" },
  { key: "advanced", label: "Advanced" },
] as const;

const SKILL_LEVEL_LABELS: Record<ChallengeSkillLevel, string> = {
  beginner: "2.0",
  intermediate: "3.0",
  advanced: "4.0",
};

const VALID_LEVELS = new Set<string>(ALL_SKILL_LEVELS);

/**
 * Normalizes a drill's skill levels to a deduplicated, ordered list
 * (beginner -> intermediate -> advanced). Defaults to all levels if unset.
 */
export function normalizeDrillSkillLevels(
  levels?: readonly string[] | null,
): readonly ChallengeSkillLevel[] {
  if (!levels || levels.length === 0) {
    return ALL_SKILL_LEVELS;
  }
  const present = new Set(levels.filter((l) => VALID_LEVELS.has(l)));
  if (present.size === 0) {
    return ALL_SKILL_LEVELS;
  }
  return ALL_SKILL_LEVELS.filter((level) => present.has(level));
}

/**
 * Formats a drill's skill levels into a concise display label.
 */
export function formatDrillSkillLevelLabel(levels?: readonly string[] | null): string {
  const normalized = normalizeDrillSkillLevels(levels);
  if (normalized.length === ALL_SKILL_LEVELS.length) {
    return "All Levels";
  }
  if (normalized.length === 1) {
    return SKILL_LEVEL_LABELS[normalized[0]];
  }
  if (normalized.length === 2) {
    if (normalized[0] === "beginner" && normalized[1] === "intermediate") {
      return "2.0–3.0";
    }
    if (normalized[0] === "intermediate" && normalized[1] === "advanced") {
      return "3.0–4.0";
    }
    return "2.0 & 4.0";
  }
  return "All Levels";
}

/**
 * Returns true if the drill matches the selected skill level filter.
 */
export function matchesDrillSkillLevel(
  levels: readonly string[] | null | undefined,
  activeLevel: string,
): boolean {
  if (!activeLevel || activeLevel === "all") return true;
  if (!VALID_LEVELS.has(activeLevel)) return false;
  return normalizeDrillSkillLevels(levels).includes(activeLevel as ChallengeSkillLevel);
}

/**
 * Returns searchable lowercase text representing a drill's skill levels.
 */
export function drillSkillLevelSearchText(levels?: readonly string[] | null): string {
  const normalized = normalizeDrillSkillLevels(levels);
  const terms: string[] = [formatDrillSkillLevelLabel(normalized).toLowerCase()];
  for (const level of normalized) {
    terms.push(level);
    if (level === "beginner") terms.push("beg", "2.0");
    if (level === "intermediate") terms.push("mid", "int", "3.0");
    if (level === "advanced") terms.push("adv", "4.0");
  }
  return terms.join(" ");
}
