import { getTrainingService } from "@/app/actions/action-context";
import { apiOk, parseJsonBody, requireApiPlayer, withApiV1 } from "@/app/api/v1/_lib/http";
import { recordTrainingResultSchema } from "@/lib/validation/training";

export async function POST(request: Request) {
  return withApiV1(async () => {
    const accountId = await requireApiPlayer(request);
    const body = recordTrainingResultSchema.parse(await parseJsonBody(request));
    const recorded = await getTrainingService().recordResult(
      { accountId, guestPlayerId: null },
      body,
    );
    return apiOk(recorded);
  });
}
