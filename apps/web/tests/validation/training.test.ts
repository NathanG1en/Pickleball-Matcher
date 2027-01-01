import { describe, expect, it } from "vitest";
import {
  recordTrainingResultSchema,
  publishWeeklyPlanSchema,
  personalWeeklyPlanSchema,
  challengeSkillCategorySchema,
} from "@/lib/validation/training";

describe("Training Validation Schemas", () => {
  describe("challengeSkillCategorySchema", () => {
    it("validates all supported categories including strategy", () => {
      const categories = [
        "dinking",
        "third_shot",
        "serving",
        "volleys",
        "resets",
        "conditioning",
        "strategy",
      ];
      for (const cat of categories) {
        expect(challengeSkillCategorySchema.safeParse(cat).success).toBe(true);
      }
    });

    it("rejects unknown category", () => {
      expect(challengeSkillCategorySchema.safeParse("unknown_cat").success).toBe(false);
    });
  });
  describe("recordTrainingResultSchema", () => {
    it("validates valid individual attempt", () => {
      const res = recordTrainingResultSchema.safeParse({
        challengeId: "ch_wall_streak_100",
        scorePrimary: 45,
      });
      expect(res.success).toBe(true);
      if (res.success) {
        expect(res.data.scorePrimary).toBe(45);
        expect(res.data.completed).toBe(true);
      }
    });

    it("validates valid accuracy attempt", () => {
      const res = recordTrainingResultSchema.safeParse({
        challengeId: "ch_drop_accuracy_20",
        scorePrimary: 14,
        scoreSecondary: 20,
      });
      expect(res.success).toBe(true);
    });

    it("rejects negative score", () => {
      const res = recordTrainingResultSchema.safeParse({
        challengeId: "ch_drop_accuracy_20",
        scorePrimary: -1,
      });
      expect(res.success).toBe(false);
      if (!res.success) {
        expect(res.error.issues[0]?.message).toBe("Score cannot be negative");
      }
    });

    it("rejects successful score greater than total attempts", () => {
      const res = recordTrainingResultSchema.safeParse({
        challengeId: "ch_drop_accuracy_20",
        scorePrimary: 22,
        scoreSecondary: 20,
      });
      expect(res.success).toBe(false);
      if (!res.success) {
        expect(res.error.issues[0]?.message).toBe("Successful shots cannot exceed total attempts");
      }
    });
  });

  describe("publishWeeklyPlanSchema", () => {
    it("validates valid weekly plan", () => {
      const res = publishWeeklyPlanSchema.safeParse({
        groupId: "grp_123",
        year: 2026,
        weekNumber: 47,
        title: "Week 47: Drop Mastery",
        challengeIds: ["ch_wall_streak_100", "ch_drop_accuracy_20"],
      });
      expect(res.success).toBe(true);
    });

    it("rejects empty challengeIds", () => {
      const res = publishWeeklyPlanSchema.safeParse({
        groupId: "grp_123",
        year: 2026,
        weekNumber: 47,
        title: "Week 47: Drop Mastery",
        challengeIds: [],
      });
      expect(res.success).toBe(false);
    });
  });

  describe("personalWeeklyPlanSchema", () => {
    it("validates valid personal weekly plan", () => {
      const res = personalWeeklyPlanSchema.safeParse({
        year: 2026,
        weekNumber: 47,
        title: "My Week 47 Drop Goals",
        focusNotes: "Keep paddle angle low",
        challengeIds: ["ch_wall_streak_100", "ch_drop_accuracy_20"],
        customGoals: { ch_drop_accuracy_20: "18 / 20" },
      });
      expect(res.success).toBe(true);
      if (res.success) {
        expect(res.data.weekNumber).toBe(47);
        expect(res.data.challengeIds).toHaveLength(2);
      }
    });

    it("rejects plans with more than 6 challenges", () => {
      const res = personalWeeklyPlanSchema.safeParse({
        year: 2026,
        weekNumber: 47,
        title: "Overambitious Plan",
        challengeIds: ["c1", "c2", "c3", "c4", "c5", "c6", "c7"],
      });
      expect(res.success).toBe(false);
      if (!res.success) {
        expect(res.error.issues[0]?.message).toBe("Maximum 6 challenges per week");
      }
    });
  });

  describe("past practiceDate & partner scores", () => {
    it("accepts a valid past practiceDate and partnerScorePrimary", () => {
      const res = recordTrainingResultSchema.safeParse({
        challengeId: "ch_dink_711_game",
        scorePrimary: 11,
        partnerScorePrimary: 8,
        practiceDate: "2025-11-15",
      });
      expect(res.success).toBe(true);
    });

    it("rejects a future practiceDate", () => {
      const res = recordTrainingResultSchema.safeParse({
        challengeId: "ch_dink_711_game",
        scorePrimary: 11,
        practiceDate: "2099-01-01",
      });
      expect(res.success).toBe(false);
    });

    it("rejects negative partnerScorePrimary", () => {
      const res = recordTrainingResultSchema.safeParse({
        challengeId: "ch_dink_711_game",
        scorePrimary: 11,
        partnerScorePrimary: -1,
      });
      expect(res.success).toBe(false);
    });

    it("rejects oversized scores and excessive partner lists", () => {
      expect(
        recordTrainingResultSchema.safeParse({
          challengeId: "ch_dink_711_game",
          scorePrimary: 1_000_000,
        }).success,
      ).toBe(false);

      expect(
        recordTrainingResultSchema.safeParse({
          challengeId: "ch_dink_711_game",
          scorePrimary: 10,
          participantPlayerIds: Array.from({ length: 21 }, (_, i) => `p-${i}`),
        }).success,
      ).toBe(false);
    });

    it("rejects negative target benchmarks and overly long custom goals", () => {
      expect(
        personalWeeklyPlanSchema.safeParse({
          year: 2026,
          weekNumber: 47,
          title: "Week 47",
          challengeIds: ["c1"],
          targetBenchmarks: { c1: "-5" },
        }).success,
      ).toBe(false);

      expect(
        personalWeeklyPlanSchema.safeParse({
          year: 2026,
          weekNumber: 47,
          title: "Week 47",
          challengeIds: ["c1"],
          customGoals: { c1: "x".repeat(301) },
        }).success,
      ).toBe(false);
    });
  });
});

