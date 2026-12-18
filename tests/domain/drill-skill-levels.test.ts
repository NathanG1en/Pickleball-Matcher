import { describe, expect, it } from "vitest";
import {
  drillSkillLevelSearchText,
  formatDrillSkillLevelLabel,
  matchesDrillSkillLevel,
  normalizeDrillSkillLevels,
} from "@/lib/domain/drill-skill-levels";

describe("drill-skill-levels", () => {
  it("normalizes missing or empty skill levels to all levels in canonical order", () => {
    expect(normalizeDrillSkillLevels(undefined)).toEqual(["beginner", "intermediate", "advanced"]);
    expect(normalizeDrillSkillLevels([])).toEqual(["beginner", "intermediate", "advanced"]);
    expect(normalizeDrillSkillLevels(["advanced", "beginner", "advanced"])).toEqual([
      "beginner",
      "advanced",
    ]);
  });

  it("formats single, contiguous pair, and all skill level labels", () => {
    expect(formatDrillSkillLevelLabel(["beginner"])).toBe("Beginner");
    expect(formatDrillSkillLevelLabel(["intermediate"])).toBe("Intermediate");
    expect(formatDrillSkillLevelLabel(["advanced"])).toBe("Advanced");
    expect(formatDrillSkillLevelLabel(["beginner", "intermediate"])).toBe("Beginner–Intermediate");
    expect(formatDrillSkillLevelLabel(["intermediate", "advanced"])).toBe("Intermediate–Advanced");
    expect(formatDrillSkillLevelLabel(["beginner", "intermediate", "advanced"])).toBe("All Levels");
  });

  it("matches selected skill level filters", () => {
    expect(matchesDrillSkillLevel(["beginner", "intermediate"], "all")).toBe(true);
    expect(matchesDrillSkillLevel(["beginner", "intermediate"], "beginner")).toBe(true);
    expect(matchesDrillSkillLevel(["beginner", "intermediate"], "intermediate")).toBe(true);
    expect(matchesDrillSkillLevel(["beginner", "intermediate"], "advanced")).toBe(false);
    expect(matchesDrillSkillLevel(undefined, "advanced")).toBe(true);
  });

  it("produces searchable text for level names and abbreviations", () => {
    expect(drillSkillLevelSearchText(["beginner"])).toContain("beginner");
    expect(drillSkillLevelSearchText(["beginner"])).toContain("beg");
    expect(drillSkillLevelSearchText(["intermediate", "advanced"])).toContain("intermediate");
    expect(drillSkillLevelSearchText(["intermediate", "advanced"])).toContain("advanced");
    expect(drillSkillLevelSearchText(["beginner", "intermediate", "advanced"])).toContain(
      "all levels",
    );
  });
});
