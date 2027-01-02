import { getSessionAdminService } from "@/app/actions/action-context";
import { apiOk, requireApiGroupAction, withApiV1 } from "@/app/api/v1/_lib/http";
import { parseSessionBody, type SessionRouteContext } from "@/app/api/v1/_lib/sessions";
import { setMyAttendanceSchema } from "@relly/core/validation/session";

/** A player leaving after this round, or staying. The player is always the one signed in. */
export async function PATCH(request: Request, context: SessionRouteContext) {
  return withApiV1(async () => {
    const ids = await context.params;
    const { access } = await requireApiGroupAction(request, ids.groupId, "view_session");
    const { present } = await parseSessionBody(request, setMyAttendanceSchema, ids);
    const updated = await getSessionAdminService().setMyAttendance(access, ids.sessionId, present);
    return apiOk({ leftRound: updated.leftRound });
  });
}
