import { getActionSessionService } from "@/app/actions/action-context";
import { recordMultipleResultsMutationSchema } from "@relly/core/validation/results";
import {
  apiOk,
  parseJsonBody,
  requireApiGroupAction,
  withApiV1,
} from "@/app/api/v1/_lib/http";

export async function POST(
  request: Request,
  context: { params: Promise<{ groupId: string; sessionId: string }> },
) {
  return withApiV1(async () => {
    const { groupId, sessionId } = await context.params;
    await requireApiGroupAction(request, groupId, "organize");
    const raw = (await parseJsonBody(request)) as Record<string, unknown>;
    const input = recordMultipleResultsMutationSchema.parse({ ...raw, groupId, sessionId });
    const matches = await getActionSessionService().recordMultipleResults(
      input.results,
      { groupId },
    );
    return apiOk({ matches });
  });
}
