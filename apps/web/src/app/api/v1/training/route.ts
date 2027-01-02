import { getActionRepository } from "@/app/actions/action-context";
import { apiOk, requireApiPlayer, withApiV1 } from "@/app/api/v1/_lib/http";
import {
  calculateWeeklyStreak,
  getWeekNumberFromDate,
} from "@/lib/domain/training-calculator";

export async function GET(request: Request) {
  return withApiV1(async () => {
    const accountId = await requireApiPlayer(request);
    const repository = getActionRepository();
    const [plans, recentResults, drills] = await Promise.all([
      repository.listPersonalTrainingPlans(accountId),
      repository.listAccountTrainingResults(accountId, 100),
      repository.listChallengeTemplates(),
    ]);

    const { year: currentYear, weekNumber: currentWeekNumber } = getWeekNumberFromDate();
    const streakWeeks = calculateWeeklyStreak(
      recentResults.map((r) => new Date(r.recordedAt)),
    );

    const drillById = new Map(drills.map((d) => [d.id, d]));
    const personalBests: Record<string, number> = {};
    for (const r of recentResults) {
      const drill = drillById.get(r.challengeId);
      const higherIsBetter = drill?.higherIsBetter ?? true;
      const existing = personalBests[r.challengeId];
      if (
        existing === undefined ||
        (higherIsBetter ? r.metricValue > existing : r.metricValue < existing)
      ) {
        personalBests[r.challengeId] = r.metricValue;
      }
    }

    return apiOk({
      plans,
      recentResults,
      drills,
      currentYear,
      currentWeekNumber,
      streakWeeks,
      personalBests,
    });
  });
}
