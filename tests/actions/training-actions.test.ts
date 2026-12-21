import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  recordTrainingResultAction,
  publishWeeklyPlanAction,
  savePersonalWeeklyPlanAction,
  addDrillToPersonalPlanAction,
  removeDrillFromPersonalPlanAction,
  updatePersonalPlanItemBenchmarkAction,
  addDrillToGroupPlanAction,
  deleteTrainingResultAction,
  updateTrainingResultAction,
  respondPartnerTrainingRequestAction,
} from "@/app/actions/training";
import { getWeekNumberFromDate } from "@/lib/domain/training-calculator";
import { InMemoryRepositories } from "@/test-support/in-memory-repositories";
import { setActionRepository } from "@/app/actions/action-context";

// Mock next/cache
vi.mock("next/cache", () => ({
  revalidatePath: vi.fn(),
}));

// Mock player auth cookies
vi.mock("@/app/actions/action-context", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/app/actions/action-context")>();
  return {
    ...actual,
    getActivePlayerAccountId: vi.fn(async () => "acc-1"),
    requireOrganizer: vi.fn(async (groupId: string) => {
      if (groupId === "group-unauthorized") {
        throw new Error("Unauthorized");
      }
      return null;
    }),
  };
});

describe("Training Server Actions", () => {
  let repository: InMemoryRepositories;

  beforeEach(() => {
    repository = new InMemoryRepositories({
      groups: [
        {
          id: "group-1",
          name: "Tuesday Picklers",
          organizerPinHash: "hash",
          createdAt: new Date(),
        },
      ],
      playerAccounts: [
        {
          id: "acc-1",
          username: "dinker",
          name: "Dan Dinker",
          skillLevel: "intermediate",
          initialRating: 1000,
          createdAt: new Date(),
        },
      ],
      players: [
        {
          id: "p1",
          groupId: "group-1",
          name: "Dan Dinker",
          initialRating: 1000,
          rating: 1000,
          ratedGamesPlayed: 0,
          active: true,
          accountId: "acc-1",
        },
        {
          id: "p2",
          groupId: "group-1",
          name: "Sally Softgame",
          initialRating: 1000,
          rating: 1000,
          ratedGamesPlayed: 0,
          active: true,
          accountId: "acc-2",
        },
      ],
      challengeTemplates: [
        {
          id: "ch_wall_streak",
          scope: "system",
          title: "Wall Dink Streak",
          slug: "wall-dink-streak",
          description: "Wall practice",
          instructions: "Hit against wall",
          skillCategory: "dinking",
          participantFormat: "individual",
          trackingFormat: "highest_score",
          scoreUnit: "dinks",
          higherIsBetter: true,
          isActive: true,
          createdAt: new Date(),
          updatedAt: new Date(),
        },
        {
          id: "ch_drop_accuracy",
          scope: "system",
          title: "Drop Target Test",
          slug: "drop-target-test",
          description: "Hit 20 drops",
          instructions: "Drop test",
          skillCategory: "third_shot",
          participantFormat: "partner",
          trackingFormat: "accuracy",
          scoreUnit: "drops",
          higherIsBetter: true,
          defaultTargetGoal: 70,
          isActive: true,
          createdAt: new Date(),
          updatedAt: new Date(),
        },
        {
          id: "ch_seven_shot",
          scope: "system",
          title: "Seven-Shot Patience",
          slug: "seven-shot-patience",
          description: "Group drill",
          instructions: "Play 7 shots",
          skillCategory: "strategy",
          participantFormat: "group",
          trackingFormat: "completion",
          scoreUnit: "rallies",
          higherIsBetter: true,
          isActive: true,
          createdAt: new Date(),
          updatedAt: new Date(),
        },
      ],
    });
    setActionRepository(repository);
  });

  it("records a solo individual attempt and sets personal best", async () => {
    const res = await recordTrainingResultAction({
      challengeId: "ch_wall_streak",
      scorePrimary: 35,
    });

    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.data.metricValue).toBe(35);
      expect(res.data.isPersonalBest).toBe(true);
      expect(res.data.pointsEarned).toBeGreaterThanOrEqual(10);
    }

    const pbs = await repository.getPlayerPersonalBests("acc-1");
    expect(pbs.get("ch_wall_streak")).toBe(35);
  });

  it("records accuracy attempt and calculates percentage", async () => {
    const res = await recordTrainingResultAction({
      challengeId: "ch_drop_accuracy",
      scorePrimary: 16,
      scoreSecondary: 20,
      groupId: "group-1",
      participantPlayerIds: ["p2"],
    });

    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.data.metricValue).toBe(80); // 16/20 = 80%
      expect(res.data.isPersonalBest).toBe(true);
    }

    // Verify exactly 1 result row was created, with 2 participant entries
    expect(repository.state.trainingResults).toHaveLength(1);
    expect(repository.state.trainingParticipants).toHaveLength(2);
    expect(repository.state.trainingParticipants.some((p) => p.playerId === "p2")).toBe(true);
  });

  it("updates personal best only when a higher score is achieved", async () => {
    // Attempt 1: 40 streak
    await recordTrainingResultAction({
      challengeId: "ch_wall_streak",
      scorePrimary: 40,
    });

    // Attempt 2: 25 streak (lower, not a PB)
    const lowerRes = await recordTrainingResultAction({
      challengeId: "ch_wall_streak",
      scorePrimary: 25,
    });
    expect(lowerRes.ok).toBe(true);
    if (lowerRes.ok) {
      expect(lowerRes.data.isPersonalBest).toBe(false);
    }

    // Attempt 3: 55 streak (higher, is a PB)
    const higherRes = await recordTrainingResultAction({
      challengeId: "ch_wall_streak",
      scorePrimary: 55,
    });
    expect(higherRes.ok).toBe(true);
    if (higherRes.ok) {
      expect(higherRes.data.isPersonalBest).toBe(true);
    }

    const pbs = await repository.getPlayerPersonalBests("acc-1");
    expect(pbs.get("ch_wall_streak")).toBe(55);
  });

  it("allows organizers to publish a weekly training plan with group and partner drills", async () => {
    const res = await publishWeeklyPlanAction({
      groupId: "group-1",
      year: 2026,
      weekNumber: 47,
      title: "Week 47 Focus",
      focusNotes: "Keep paddle high",
      challengeIds: ["ch_seven_shot", "ch_drop_accuracy"],
      targetBenchmarks: { ch_drop_accuracy: 85 },
    });

    expect(res.ok).toBe(true);
    const planData = await repository.getWeeklyTrainingPlan("group-1", 2026, 47);
    expect(planData).not.toBeNull();
    expect(planData?.plan.title).toBe("Week 47 Focus");
    expect(planData?.items).toHaveLength(2);
    expect(planData?.items.find((i) => i.challengeId === "ch_drop_accuracy")?.targetBenchmark).toBe(85);
  });

  it("rejects group weekly plan if an individual drill is included", async () => {
    const res = await publishWeeklyPlanAction({
      groupId: "group-1",
      year: 2026,
      weekNumber: 47,
      title: "Week 47 Focus",
      challengeIds: ["ch_wall_streak"],
    });

    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.error).toBe("Individual drills cannot be added to a group plan.");
    }
  });

  it("rejects weekly plan creation if user is not organizer", async () => {
    const res = await publishWeeklyPlanAction({
      groupId: "group-unauthorized",
      year: 2026,
      weekNumber: 47,
      title: "Unauthorized Plan",
      challengeIds: ["ch_seven_shot"],
    });

    expect(res.ok).toBe(false);
  });

  it("allows players to construct and update their personal weekly training plan", async () => {
    const now = new Date();
    const { weekNumber: currentWeekNumber } = getWeekNumberFromDate(now);

    const res = await savePersonalWeeklyPlanAction({
      year: now.getFullYear(),
      weekNumber: currentWeekNumber,
      title: "My Personal Drop & Dink Goals",
      focusNotes: "Stay relaxed on resets",
      challengeIds: ["ch_wall_streak", "ch_drop_accuracy"],
      customGoals: { ch_drop_accuracy: "Hit 15/20 drops" },
      targetBenchmarks: { ch_drop_accuracy: 85 },
    });

    expect(res.ok).toBe(true);
    const planData = await repository.getPersonalWeeklyTrainingPlan("acc-1", now.getFullYear(), currentWeekNumber);
    expect(planData).not.toBeNull();
    expect(planData?.plan.title).toBe("My Personal Drop & Dink Goals");
    expect(planData?.items).toHaveLength(2);
    expect(planData?.items[1].customGoalDescription).toBe("Hit 15/20 drops");
    expect(planData?.items[1].targetBenchmark).toBe(85);

    // Record an attempt for one of the challenges in the plan (even if personal planItemId is passed)
    const recordRes = await recordTrainingResultAction({
      challengeId: "ch_wall_streak",
      planItemId: planData!.items[0].id,
      scorePrimary: 30,
    });
    expect(recordRes.ok).toBe(true);

    // Record an attempt for ch_drop_accuracy where accuracy is 80% (16/20). Default goal is 70%, but custom targetBenchmark is 85%.
    const accuracyRes = await recordTrainingResultAction({
      challengeId: "ch_drop_accuracy",
      scorePrimary: 16,
      scoreSecondary: 20,
    });
    expect(accuracyRes.ok).toBe(true);
    if (accuracyRes.ok) {
      expect(accuracyRes.data.metTargetBenchmark).toBe(false);
    }

    // Record with 90% (18/20), which meets custom 85% targetBenchmark
    const accuracyRes2 = await recordTrainingResultAction({
      challengeId: "ch_drop_accuracy",
      scorePrimary: 18,
      scoreSecondary: 20,
    });
    expect(accuracyRes2.ok).toBe(true);
    if (accuracyRes2.ok) {
      expect(accuracyRes2.data.metTargetBenchmark).toBe(true);
    }

    const completedResults = await repository.listTrainingResultsForPersonalPlan(planData!.plan.id);
    expect(completedResults).toHaveLength(3);
    expect(completedResults[0].challengeId).toBe("ch_wall_streak");
    expect(completedResults[0].planItemId).toBeNull();
  });

  it("counts a Sunday attempt toward that week's personal plan and not the next week's", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    try {
      // Sunday Nov 22, 2026 is the first day of week 48 in the app.
      vi.setSystemTime(new Date(2026, 10, 22, 10, 0));
      const { year, weekNumber } = getWeekNumberFromDate();
      expect(weekNumber).toBe(48);

      await savePersonalWeeklyPlanAction({
        year,
        weekNumber,
        title: "Sunday plan",
        challengeIds: ["ch_wall_streak"],
      });
      const planData = await repository.getPersonalWeeklyTrainingPlan("acc-1", year, weekNumber);
      expect(planData).not.toBeNull();

      await recordTrainingResultAction({ challengeId: "ch_wall_streak", scorePrimary: 20 });

      // The following Sunday starts week 49 and must not count toward week 48.
      vi.setSystemTime(new Date(2026, 10, 29, 10, 0));
      await recordTrainingResultAction({ challengeId: "ch_wall_streak", scorePrimary: 25 });

      const weekResults = await repository.listTrainingResultsForPersonalPlan(planData!.plan.id);
      expect(weekResults.map((r) => r.scorePrimary)).toEqual([20]);
    } finally {
      vi.useRealTimers();
    }
  });

  it("undoes a saved attempt and returns the restored personal best", async () => {
    const first = await recordTrainingResultAction({ challengeId: "ch_wall_streak", scorePrimary: 30 });
    const second = await recordTrainingResultAction({ challengeId: "ch_wall_streak", scorePrimary: 45 });
    expect(first.ok && second.ok).toBe(true);
    if (!first.ok || !second.ok) return;
    expect(second.data.isPersonalBest).toBe(true);

    const undo = await deleteTrainingResultAction({
      resultId: second.data.resultId,
      challengeId: "ch_wall_streak",
    });
    expect(undo).toEqual({ ok: true, data: { personalBest: 30 } });

    const pbs = await repository.getPlayerPersonalBests("acc-1");
    expect(pbs.get("ch_wall_streak")).toBe(30);

    // Undoing the only remaining attempt clears the personal best.
    const undoFirst = await deleteTrainingResultAction({
      resultId: first.data.resultId,
      challengeId: "ch_wall_streak",
    });
    expect(undoFirst).toEqual({ ok: true, data: { personalBest: null } });

    // A second undo of the same attempt fails with a clear message.
    const again = await deleteTrainingResultAction({
      resultId: first.data.resultId,
      challengeId: "ch_wall_streak",
    });
    expect(again.ok).toBe(false);
  });

  it("returns each drill's most recent result for the Last time reference", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    try {
      vi.setSystemTime(new Date(2026, 10, 20, 9, 0));
      await recordTrainingResultAction({ challengeId: "ch_wall_streak", scorePrimary: 40 });
      vi.setSystemTime(new Date(2026, 10, 22, 9, 0));
      await recordTrainingResultAction({ challengeId: "ch_wall_streak", scorePrimary: 25 });
      await recordTrainingResultAction({ challengeId: "ch_drop_accuracy", scorePrimary: 14, scoreSecondary: 20 });
    } finally {
      vi.useRealTimers();
    }

    const latest = await repository.getPlayerLatestTrainingResults("acc-1");
    expect(latest.get("ch_wall_streak")?.scorePrimary).toBe(25);
    expect(latest.get("ch_drop_accuracy")?.metricValue).toBe(70);
    expect((await repository.getPlayerLatestTrainingResults("acc-unknown")).size).toBe(0);
  });

  it("rejects personal weekly plan if a group drill is included", async () => {
    const res = await savePersonalWeeklyPlanAction({
      year: 2026,
      weekNumber: 48,
      title: "Invalid Personal Plan",
      challengeIds: ["ch_seven_shot"],
    });

    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.error).toBe("Group drills cannot be added to an individual plan.");
    }
  });

  it("allows adding a drill from the library directly into a personal plan and rejects group drills", async () => {
    // Adding a group drill to a personal plan is rejected
    const groupRes = await addDrillToPersonalPlanAction("ch_seven_shot");
    expect(groupRes.ok).toBe(false);
    if (!groupRes.ok) {
      expect(groupRes.error).toBe("Group drills cannot be added to an individual training week.");
    }

    // Add individual drill when no plan exists yet (creates plan with drill)
    const res1 = await addDrillToPersonalPlanAction("ch_wall_streak");
    expect(res1.ok).toBe(true);

    // Add another partner drill from the library
    const res2 = await addDrillToPersonalPlanAction("ch_drop_accuracy");
    expect(res2.ok).toBe(true);
    if (res2.ok) {
      expect(res2.data.alreadyPresent).toBe(false);
    }

    // Adding same drill again indicates alreadyPresent: true
    const res3 = await addDrillToPersonalPlanAction("ch_drop_accuracy");
    expect(res3.ok).toBe(true);
    if (res3.ok) {
      expect(res3.data.alreadyPresent).toBe(true);
    }
  });

  it("allows organizers to add group and partner drills to a group weekly plan and rejects individual drills", async () => {
    // Adding an individual drill to a group plan is rejected
    const indivRes = await addDrillToGroupPlanAction("group-1", "ch_wall_streak");
    expect(indivRes.ok).toBe(false);
    if (!indivRes.ok) {
      expect(indivRes.error).toBe("Individual drills cannot be added to a group plan.");
    }

    // Adding group drill succeeds
    const res1 = await addDrillToGroupPlanAction("group-1", "ch_seven_shot");
    expect(res1.ok).toBe(true);

    // Adding partner drill succeeds
    const res2 = await addDrillToGroupPlanAction("group-1", "ch_drop_accuracy");
    expect(res2.ok).toBe(true);
    if (res2.ok) {
      expect(res2.data.alreadyPresent).toBe(false);
    }
  });

  it("allows removing a drill from a personal plan and re-indexes remaining items", async () => {
    // Add two drills to plan
    await addDrillToPersonalPlanAction("ch_wall_streak");
    await addDrillToPersonalPlanAction("ch_drop_accuracy");

    const now = new Date();
    const { weekNumber } = getWeekNumberFromDate(now);
    const beforePlan = await repository.getPersonalWeeklyTrainingPlan("acc-1", now.getFullYear(), weekNumber);
    expect(beforePlan?.items.length).toBe(2);

    // Remove first drill
    const removeRes = await removeDrillFromPersonalPlanAction("ch_wall_streak");
    expect(removeRes.ok).toBe(true);
    if (removeRes.ok) {
      expect(removeRes.data.removed).toBe(true);
    }

    const afterPlan = await repository.getPersonalWeeklyTrainingPlan("acc-1", now.getFullYear(), weekNumber);
    expect(afterPlan?.items.length).toBe(1);
    expect(afterPlan?.items[0].challengeId).toBe("ch_drop_accuracy");
    expect(afterPlan?.items[0].sortOrder).toBe(0);

    // Removing a drill not in plan returns removed: false
    const notFoundRes = await removeDrillFromPersonalPlanAction("ch_non_existent");
    expect(notFoundRes.ok).toBe(true);
    if (notFoundRes.ok) {
      expect(notFoundRes.data.removed).toBe(false);
    }
  });

  it("allows updating target benchmarks on personal weekly plan drills", async () => {
    // Add a drill to personal plan
    await addDrillToPersonalPlanAction("ch_wall_streak");

    // Update target benchmark to 25
    const updateRes = await updatePersonalPlanItemBenchmarkAction({
      challengeId: "ch_wall_streak",
      targetBenchmark: 25,
    });
    expect(updateRes.ok).toBe(true);

    const now = new Date();
    const { weekNumber } = getWeekNumberFromDate(now);
    const planData = await repository.getPersonalWeeklyTrainingPlan("acc-1", now.getFullYear(), weekNumber);
    expect(planData?.items[0].targetBenchmark).toBe(25);

    // Clear target benchmark by setting to null
    const clearRes = await updatePersonalPlanItemBenchmarkAction({
      challengeId: "ch_wall_streak",
      targetBenchmark: null,
    });
    expect(clearRes.ok).toBe(true);
    const updatedPlan = await repository.getPersonalWeeklyTrainingPlan("acc-1", now.getFullYear(), weekNumber);
    expect(updatedPlan?.items[0].targetBenchmark).toBeNull();

    // Reject negative target benchmark
    const invalidRes = await updatePersonalPlanItemBenchmarkAction({
      challengeId: "ch_wall_streak",
      targetBenchmark: -5,
    });
    expect(invalidRes.ok).toBe(false);
  });

  it("links a partner on a personal partner drill attempt without groupId", async () => {
    const res = await recordTrainingResultAction({
      challengeId: "ch_drop_accuracy",
      scorePrimary: 16,
      scoreSecondary: 20,
      participantPlayerIds: ["p2"],
    });
    expect(res.ok).toBe(true);

    const results = await repository.listTrainingResultsForChallenge("ch_drop_accuracy", {
      accountId: "acc-1",
    });
    expect(results).toHaveLength(1);
    const partner = results[0].participants?.find((p) => p.role === "partner");
    expect(partner).toBeDefined();
    expect(partner?.playerId).toBe("p2");
    expect(partner?.playerName).toBe("Sally Softgame");
  });

  it("records an attempt on a past practiceDate", async () => {
    const res = await recordTrainingResultAction({
      challengeId: "ch_wall_streak",
      scorePrimary: 42,
      practiceDate: "2025-10-15",
    });
    expect(res.ok).toBe(true);

    const results = await repository.listAccountTrainingResults("acc-1");
    expect(results).toHaveLength(1);
    const d = new Date(results[0].recordedAt);
    expect(d.getFullYear()).toBe(2025);
    expect(d.getMonth()).toBe(9); // October
    expect(d.getDate()).toBe(15);
  });

  it("edits a recorded attempt's score, date, and notes", async () => {
    const rec = await recordTrainingResultAction({
      challengeId: "ch_drop_accuracy",
      scorePrimary: 12,
      scoreSecondary: 20,
      notes: "Initial try",
    });
    expect(rec.ok).toBe(true);
    if (!rec.ok) return;

    const editRes = await updateTrainingResultAction({
      resultId: rec.data.resultId,
      challengeId: "ch_drop_accuracy",
      scorePrimary: 18,
      scoreSecondary: 20,
      notes: "Corrected count",
      practiceDate: "2025-11-01",
    });
    expect(editRes.ok).toBe(true);
    if (editRes.ok) {
      expect(editRes.data.result.scorePrimary).toBe(18);
      expect(editRes.data.result.metricValue).toBe(90);
      expect(editRes.data.result.notes).toBe("Corrected count");
      expect(editRes.data.personalBest).toBe(90);
    }
  });

  it("creates a pending partner request with partner's own score and supports accept/reject", async () => {
    await repository.createPlayerAccount({
      id: "acc-2",
      name: "Sally Softgame",
      email: "sally@example.com",
      username: "sally",
      skillLevel: "intermediate",
      initialRating: 1000,
      createdAt: new Date(),
    });

    // acc-1 records a partner drill with Sally and enters Sally's separate score (19/20 = 95%)
    const rec = await recordTrainingResultAction({
      challengeId: "ch_drop_accuracy",
      groupId: "group-1",
      scorePrimary: 15,
      scoreSecondary: 20,
      partnerScorePrimary: 19,
      partnerScoreSecondary: 20,
      participantPlayerIds: ["p2"],
    });
    expect(rec.ok).toBe(true);

    // Before accepting, Sally sees it as a pending request, not in her completed results
    const pendingBefore = await repository.listPendingPartnerTrainingRequests("acc-2");
    expect(pendingBefore).toHaveLength(1);
    expect(pendingBefore[0].recorderScorePrimary).toBe(15);
    expect(pendingBefore[0].partnerScorePrimary).toBe(19);
    expect(pendingBefore[0].partnerMetricValue).toBe(95);

    const resultsBefore = await repository.listAccountTrainingResults("acc-2");
    expect(resultsBefore).toHaveLength(0);

    // Switch active account to acc-2 and accept
    const { getActivePlayerAccountId } = await import("@/app/actions/action-context");
    vi.mocked(getActivePlayerAccountId).mockResolvedValue("acc-2");

    const acceptRes = await respondPartnerTrainingRequestAction({
      participantId: pendingBefore[0].participantId,
      decision: "accepted",
    });
    expect(acceptRes.ok).toBe(true);

    // Now Sally's personal best and results reflect her 95% score, not acc-1's 75%
    const pendingAfter = await repository.listPendingPartnerTrainingRequests("acc-2");
    expect(pendingAfter).toHaveLength(0);

    const resultsAfter = await repository.listAccountTrainingResults("acc-2");
    expect(resultsAfter).toHaveLength(1);
    expect(resultsAfter[0].metricValue).toBe(95);

    const pbs = await repository.getPlayerPersonalBests("acc-2");
    expect(pbs.get("ch_drop_accuracy")).toBe(95);

    // Also verify rejecting excludes the result from partner's stats
    vi.mocked(getActivePlayerAccountId).mockResolvedValue("acc-1");
    await recordTrainingResultAction({
      challengeId: "ch_wall_streak",
      groupId: "group-1",
      scorePrimary: 30,
      partnerScorePrimary: 22,
      participantPlayerIds: ["p2"],
    });
    const pendingSecond = await repository.listPendingPartnerTrainingRequests("acc-2");
    expect(pendingSecond).toHaveLength(1);

    vi.mocked(getActivePlayerAccountId).mockResolvedValue("acc-2");
    const rejectRes = await respondPartnerTrainingRequestAction({
      participantId: pendingSecond[0].participantId,
      decision: "rejected",
    });
    expect(rejectRes.ok).toBe(true);

    const resultsAfterReject = await repository.listAccountTrainingResults("acc-2");
    expect(resultsAfterReject).toHaveLength(1); // still only the accepted one

    vi.mocked(getActivePlayerAccountId).mockResolvedValue("acc-1");
  });

  it("allows adding a drill to a past week", async () => {
    const res = await addDrillToPersonalPlanAction("ch_wall_streak", {
      year: 2025,
      weekNumber: 12,
    });
    expect(res.ok).toBe(true);

    const pastWeek = await repository.getPersonalWeeklyTrainingPlan("acc-1", 2025, 12);
    expect(pastWeek?.items).toHaveLength(1);
    expect(pastWeek?.items[0].challengeId).toBe("ch_wall_streak");
  });

  it("automatically adds a recorded personal drill to that week's training week", async () => {
    const res = await recordTrainingResultAction({
      challengeId: "ch_wall_streak",
      scorePrimary: 55,
      practiceDate: "2025-10-15",
    });
    expect(res.ok).toBe(true);

    const { year, weekNumber } = getWeekNumberFromDate(new Date(2025, 9, 15, 12, 0, 0));
    const weekPlan = await repository.getPersonalWeeklyTrainingPlan("acc-1", year, weekNumber);
    expect(weekPlan).not.toBeNull();
    expect(weekPlan?.items.some((i) => i.challengeId === "ch_wall_streak")).toBe(true);
  });

  it("adds drill to training week when updating target benchmark for a drill not yet in the week", async () => {
    const res = await updatePersonalPlanItemBenchmarkAction({
      challengeId: "ch_drop_accuracy",
      targetBenchmark: 85,
      year: 2025,
      weekNumber: 20,
    });
    expect(res.ok).toBe(true);

    const weekPlan = await repository.getPersonalWeeklyTrainingPlan("acc-1", 2025, 20);
    expect(weekPlan?.items).toHaveLength(1);
    expect(weekPlan?.items[0].challengeId).toBe("ch_drop_accuracy");
    expect(weekPlan?.items[0].targetBenchmark).toBe(85);
  });

  it("allows an accepted partner to change their own score or remove their participation without changing the logger's score", async () => {
    await repository.createPlayerAccount({
      id: "acc-2",
      username: "sally",
      email: "sally@example.com",
      name: "Sally Softgame",
      skillLevel: "intermediate",
      initialRating: 1000,
      createdAt: new Date(),
    });

    const logged = await recordTrainingResultAction({
      challengeId: "ch_drop_accuracy",
      groupId: "group-1",
      scorePrimary: 15,
      scoreSecondary: 20,
      partnerScorePrimary: 12,
      partnerScoreSecondary: 20,
      participantPlayerIds: ["p2"],
    });
    expect(logged.ok).toBe(true);
    if (!logged.ok) return;

    const pending = await repository.listPendingPartnerTrainingRequests("acc-2");
    expect(pending).toHaveLength(1);

    const { getActivePlayerAccountId } = await import("@/app/actions/action-context");
    vi.mocked(getActivePlayerAccountId).mockResolvedValue("acc-2");

    const accepted = await respondPartnerTrainingRequestAction({
      participantId: pending[0].participantId,
      decision: "accepted",
    });
    expect(accepted.ok).toBe(true);

    // Partner updates their own score from 12/20 (60%) to 19/20 (95%)
    const updated = await updateTrainingResultAction({
      resultId: logged.data.resultId,
      challengeId: "ch_drop_accuracy",
      groupId: "group-1",
      scorePrimary: 19,
      scoreSecondary: 20,
    });
    expect(updated.ok).toBe(true);
    if (updated.ok) {
      expect(updated.data.result.scorePrimary).toBe(19);
      expect(updated.data.result.metricValue).toBe(95);
      expect(updated.data.personalBest).toBe(95);
    }

    // Logger's score remains 15/20 (75%)
    const loggerResults = await repository.listAccountTrainingResults("acc-1");
    expect(loggerResults[0]?.scorePrimary).toBe(15);
    expect(loggerResults[0]?.metricValue).toBe(75);
    const partnerResults = await repository.listAccountTrainingResults("acc-2");
    expect(partnerResults[0]?.scorePrimary).toBe(19);
    expect(partnerResults[0]?.metricValue).toBe(95);

    // Partner deletes their own participation; logger's result stays intact
    const removed = await deleteTrainingResultAction({
      resultId: logged.data.resultId,
      challengeId: "ch_drop_accuracy",
      groupId: "group-1",
    });
    expect(removed).toEqual({ ok: true, data: { personalBest: null } });

    const loggerAfterDelete = await repository.listAccountTrainingResults("acc-1");
    expect(loggerAfterDelete).toHaveLength(1);
    expect(loggerAfterDelete[0]?.scorePrimary).toBe(15);

    const partnerAfterDelete = await repository.listAccountTrainingResults("acc-2");
    expect(partnerAfterDelete).toHaveLength(0);

    vi.mocked(getActivePlayerAccountId).mockResolvedValue("acc-1");
  });

  it("answers with a message instead of throwing when the database fails (#227)", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    const dbError = Object.assign(new Error("connection terminated unexpectedly"), { code: "57P01" });
    vi.spyOn(repository, "getChallengeTemplate").mockRejectedValue(dbError);
    vi.spyOn(repository, "getPersonalWeeklyTrainingPlan").mockRejectedValue(dbError);

    expect(await recordTrainingResultAction({ challengeId: "ch_drop_accuracy", scorePrimary: 5, completed: true }))
      .toEqual({ ok: false, error: "Unable to save this result." });
    expect(await addDrillToPersonalPlanAction("ch_drop_accuracy"))
      .toEqual({ ok: false, error: "Unable to add this drill to your training week." });
    expect(await removeDrillFromPersonalPlanAction("ch_drop_accuracy"))
      .toEqual({ ok: false, error: "Unable to remove this drill from your training week." });
    expect(spy).toHaveBeenCalled();
    spy.mockRestore();
  });
});

