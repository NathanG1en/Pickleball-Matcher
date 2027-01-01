import { getActionRepository } from "@/app/actions/action-context";
import { apiOk, requireApiPlayer, withApiV1 } from "@/app/api/v1/_lib/http";

export async function GET(request: Request) {
  return withApiV1(async () => {
    const accountId = await requireApiPlayer(request);
    const repository = getActionRepository();
    const [plans, recentResults, drills] = await Promise.all([
      repository.listPersonalTrainingPlans(accountId),
      repository.listAccountTrainingResults(accountId, 20),
      repository.listChallengeTemplates(),
    ]);
    return apiOk({ plans, recentResults, drills });
  });
}
