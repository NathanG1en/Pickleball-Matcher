import { describe, expect, it } from "vitest";
import type { ChallengeTemplateRecord, TrainingResultRecord } from "@/lib/domain/types";
import {
  PRACTICE_SKILLS,
  computePracticeProfile,
  computeSkillHealthLevel,
  getPracticeProfileState,
  isTrendableDrill,
} from "@/lib/domain/practice-profile";

function drill(
  id: string,
  skillCategory: ChallengeTemplateRecord["skillCategory"],
  extra: Partial<ChallengeTemplateRecord> = {},
): ChallengeTemplateRecord {
  return {
    id,
    scope: "system",
    slug: id,
    title: id,
    description: "",
    instructions: "",
    skillCategory,
    participantFormat: "individual",
    trackingFormat: "highest_score",
    scoreUnit: "reps",
    higherIsBetter: true,
    defaultTargetGoal: 20,
    isActive: true,
    createdAt: new Date(2026, 0, 1),
    updatedAt: new Date(2026, 0, 1),
    ...extra,
  };
}

let seq = 0;
function result(challengeId: string, metricValue: number, recordedAt: Date): TrainingResultRecord {
  seq += 1;
  return { id: `r${seq}`, challengeId, scorePrimary: metricValue, metricValue, completed: true, recordedAt, version: 1 };
}

const now = new Date(2026, 10, 25, 12);
const daysAgo = (n: number) => new Date(2026, 10, 25 - n, 10);

describe("practice profile", () => {
  const challenges = [
    drill("dink_a", "dinking"),
    drill("dink_b", "dinking", { trackingFormat: "accuracy", defaultTargetGoal: null }),
    drill("reset_timed", "resets", { trackingFormat: "timed", higherIsBetter: false, defaultTargetGoal: 30 }),
    drill("serve_wins", "serving", { trackingFormat: "wins", defaultTargetGoal: 3 }),
    drill("volley_done", "volleys", { trackingFormat: "completion", defaultTargetGoal: null }),
  ];

  it("treats numeric drills as trendable and excludes wins/completion from trend math", () => {
    expect(isTrendableDrill(challenges[0])).toBe(true);
    expect(isTrendableDrill(challenges[1])).toBe(true);
    expect(isTrendableDrill(challenges[2])).toBe(true);
    expect(isTrendableDrill(challenges[3])).toBe(false);
    expect(isTrendableDrill(challenges[4])).toBe(false);
  });

  it("counts every drill type for 30-day balance and computes personal PR / trend without targets", () => {
    const profile = computePracticeProfile({
      challenges,
      now,
      lastPracticedAt: daysAgo(1),
      results: [
        // Dinking: 4 logs total (most practiced), dink_a beats prior best -> "pr"
        result("dink_a", 10, daysAgo(15)),
        result("dink_a", 12, daysAgo(10)),
        result("dink_a", 18, daysAgo(2)),
        result("dink_b", 40, daysAgo(5)),
        // Resets: 2 logs, timed lower is better, gets slower -> "down"
        result("reset_timed", 30, daysAgo(12)),
        result("reset_timed", 45, daysAgo(3)),
        // Serving (wins) & Volleys (completion): counted in balance, no trend
        result("serve_wins", 3, daysAgo(1)),
        result("volley_done", 1, daysAgo(4)),
        // Outside 30-day window -> ignored
        result("dink_a", 25, daysAgo(45)),
      ],
    });

    expect(profile.skills.map((s) => s.key)).toEqual(PRACTICE_SKILLS.map((s) => s.key));
    const byKey = Object.fromEntries(profile.skills.map((s) => [s.key, s]));

    expect(byKey.dinking.attempts).toBe(4);
    expect(byKey.dinking.drillsTried).toBe(2);
    expect(byKey.dinking.balanceRatio).toBe(1);
    expect(byKey.dinking.trend).toBe("pr");

    expect(byKey.resets.attempts).toBe(2);
    expect(byKey.resets.balanceRatio).toBe(0.5);
    expect(byKey.resets.trend).toBe("down");

    expect(byKey.serving.attempts).toBe(1);
    expect(byKey.serving.balanceRatio).toBe(0.25);
    expect(byKey.serving.trend).toBeNull();

    expect(byKey.volleys.attempts).toBe(1);
    expect(byKey.volleys.trend).toBeNull();

    expect(byKey.strategy.attempts).toBe(0);
    expect(byKey.strategy.balanceRatio).toBe(0);
    expect(byKey.strategy.trend).toBeNull();

    expect(profile.practicedCount).toBe(4);
    expect(profile.maxAttempts).toBe(4);
    expect(profile.mostPracticed?.key).toBe("dinking");
    expect(profile.leastPracticed?.attempts).toBe(1);
    expect(profile.daysSinceLastPractice).toBe(1);
  });

  it("detects improving and steady trends without hitting a PR", () => {
    const profile = computePracticeProfile({
      challenges,
      now,
      lastPracticedAt: daysAgo(1),
      results: [
        // Dinking: older [10, 12] avg 11, newer [20, 18] avg 19 (not PR since 20 was earlier) -> "up"
        result("dink_a", 10, daysAgo(12)),
        result("dink_a", 12, daysAgo(10)),
        result("dink_a", 20, daysAgo(5)),
        result("dink_a", 18, daysAgo(1)),
        // Resets: 30 -> 30 -> "steady"
        result("reset_timed", 30, daysAgo(8)),
        result("reset_timed", 30, daysAgo(2)),
      ],
    });

    const byKey = Object.fromEntries(profile.skills.map((s) => [s.key, s]));
    expect(byKey.dinking.trend).toBe("up");
    expect(byKey.resets.trend).toBe("steady");
  });

  it("returns an empty profile when no results exist", () => {
    const profile = computePracticeProfile({ challenges, results: [], now });
    expect(profile.practicedCount).toBe(0);
    expect(profile.maxAttempts).toBe(0);
    expect(profile.mostPracticed).toBeNull();
    expect(profile.leastPracticed).toBeNull();
    expect(profile.daysSinceLastPractice).toBeNull();
    expect(
      profile.skills.every(
        (s) => s.attempts === 0 && s.balanceRatio === 0 && s.trend === null && s.healthLevel === 0,
      ),
    ).toBe(true);
  });

  it("computes skill health bar levels (0–4): +1 per practice attempt and decays weekly without practice", () => {
    expect(computeSkillHealthLevel(0, null)).toBe(0);
    expect(computeSkillHealthLevel(1, 0)).toBe(1);
    expect(computeSkillHealthLevel(2, 0)).toBe(2);
    expect(computeSkillHealthLevel(3, 0)).toBe(3);
    expect(computeSkillHealthLevel(4, 0)).toBe(4);
    expect(computeSkillHealthLevel(6, 0)).toBe(4);
    expect(computeSkillHealthLevel(4, 6)).toBe(4);
    expect(computeSkillHealthLevel(4, 7)).toBe(3);
    expect(computeSkillHealthLevel(4, 14)).toBe(2);
    expect(computeSkillHealthLevel(4, 21)).toBe(1);
    expect(computeSkillHealthLevel(4, 30)).toBe(0);
    expect(computeSkillHealthLevel(1, 7)).toBe(0);
  });

  it("tells apart never practiced, stale, and active profiles", () => {
    expect(getPracticeProfileState({ practicedCount: 0, daysSinceLastPractice: null })).toBe("never");
    expect(getPracticeProfileState({ practicedCount: 0, daysSinceLastPractice: 35 })).toBe("stale");
    expect(getPracticeProfileState({ practicedCount: 0, daysSinceLastPractice: 30 })).toBe("stale");
    expect(getPracticeProfileState({ practicedCount: 1, daysSinceLastPractice: 2 })).toBe("active");
  });

  it("is stale when the only results fall outside the 30-day window", () => {
    const profile = computePracticeProfile({
      challenges,
      now,
      lastPracticedAt: daysAgo(45),
      results: [result("dink_a", 20, daysAgo(45))],
    });
    expect(getPracticeProfileState(profile)).toBe("stale");
  });
});
