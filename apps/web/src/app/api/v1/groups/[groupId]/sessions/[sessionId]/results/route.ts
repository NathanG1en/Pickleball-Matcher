import { getActionSessionService } from "@/app/actions/action-context";
import { apiOk, withApiV1 } from "@/app/api/v1/_lib/http";
import { parseSessionBody, requireApiSessionOrganizer, type SessionRouteContext } from "@/app/api/v1/_lib/sessions";
import { recordMultipleResultsMutationSchema } from "@relly/core/validation/results";

export async function POST(request: Request, context: SessionRouteContext) {
  return withApiV1(async () => {
    const ids = await context.params;
    await requireApiSessionOrganizer(request, ids.groupId, ids.sessionId);
    const input = await parseSessionBody(request, recordMultipleResultsMutationSchema, ids);
    const matches = await getActionSessionService().recordMultipleResults(input.results, ids);
    return apiOk({ matches });
  });
}
