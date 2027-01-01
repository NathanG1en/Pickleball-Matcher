import { getActionSessionService } from "@/app/actions/action-context";
import { changeAttendanceSchema } from "@relly/core/validation/session";
import {
  apiOk,
  parseJsonBody,
  requireApiGroupAction,
  withApiV1,
} from "@/app/api/v1/_lib/http";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ groupId: string; sessionId: string }> },
) {
  return withApiV1(async () => {
    const { groupId, sessionId } = await context.params;
    await requireApiGroupAction(request, groupId, "organize");
    const raw = (await parseJsonBody(request)) as Record<string, unknown>;
    const input = changeAttendanceSchema.parse({ ...raw, groupId, sessionId });
    const attendance = await getActionSessionService().changeAttendance(input);
    return apiOk({ attendance });
  });
}
