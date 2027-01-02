import { getTrainingService } from "@/app/actions/action-context";
import { apiOk, parseJsonBody, requireApiPlayer, withApiV1 } from "@/app/api/v1/_lib/http";
import { mutatePersonalPlanDrillSchema } from "@/lib/validation/training";

export async function POST(request: Request) {
  return withApiV1(async () => {
    const accountId = await requireApiPlayer(request);
    const body = mutatePersonalPlanDrillSchema.parse(await parseJsonBody(request));
    const result = await getTrainingService().addDrillToPersonalPlan(
      accountId,
      body.challengeId,
      body.weekOverride,
    );
    return apiOk(result);
  });
}

export async function DELETE(request: Request) {
  return withApiV1(async () => {
    const accountId = await requireApiPlayer(request);
    const body = mutatePersonalPlanDrillSchema.parse(await parseJsonBody(request));
    const result = await getTrainingService().removeDrillFromPersonalPlan(
      accountId,
      body.challengeId,
      body.weekOverride,
    );
    return apiOk(result);
  });
}
