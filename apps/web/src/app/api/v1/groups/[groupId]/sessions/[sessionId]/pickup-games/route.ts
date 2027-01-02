import { getSessionAdminService } from "@/app/actions/action-context";
import { apiOk, requireApiGroupAction, withApiV1 } from "@/app/api/v1/_lib/http";
import { parseSessionBody, type SessionRouteContext } from "@/app/api/v1/_lib/sessions";
import { submitSessionPickupGameSchema } from "@relly/core/validation/session";

/** Logs a game played beside the round. The service decides who may, as it does on the web. */
export async function POST(request: Request, context: SessionRouteContext) {
  return withApiV1(async () => {
    const ids = await context.params;
    const { access } = await requireApiGroupAction(request, ids.groupId, "view_session");
    const input = await parseSessionBody(request, submitSessionPickupGameSchema, ids);
    return apiOk(await getSessionAdminService().recordPickupGame(access, ids.sessionId, input), 201);
  });
}
