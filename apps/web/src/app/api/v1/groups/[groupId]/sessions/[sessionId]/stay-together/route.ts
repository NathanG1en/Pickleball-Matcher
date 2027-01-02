import { getActionSessionService } from "@/app/actions/action-context";
import { apiOk, withApiV1 } from "@/app/api/v1/_lib/http";
import { parseSessionBody, requireApiSessionOrganizer, type SessionRouteContext } from "@/app/api/v1/_lib/sessions";
import { updateStayTogetherPairsSchema } from "@relly/core/validation/session";

export async function PUT(request: Request, context: SessionRouteContext) {
  return withApiV1(async () => {
    const ids = await context.params;
    await requireApiSessionOrganizer(request, ids.groupId, ids.sessionId);
    const input = await parseSessionBody(request, updateStayTogetherPairsSchema, ids);
    return apiOk({ session: await getActionSessionService().updateStayTogetherPairs(input) });
  });
}
