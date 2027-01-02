import { getActionSessionService } from "@/app/actions/action-context";
import { apiOk, withApiV1 } from "@/app/api/v1/_lib/http";
import { parseSessionBody, requireApiSessionOrganizer, type SessionRouteContext } from "@/app/api/v1/_lib/sessions";
import { changeAttendanceSchema } from "@relly/core/validation/session";

// The service checks the change against the stored session, so the sender needs no version.
const attendanceBodySchema = changeAttendanceSchema.partial({ sessionVersion: true, idempotencyKey: true });

export async function PATCH(request: Request, context: SessionRouteContext) {
  return withApiV1(async () => {
    const ids = await context.params;
    await requireApiSessionOrganizer(request, ids.groupId, ids.sessionId);
    const input = await parseSessionBody(request, attendanceBodySchema, ids);
    return apiOk({ attendance: await getActionSessionService().changeAttendance(input) });
  });
}
