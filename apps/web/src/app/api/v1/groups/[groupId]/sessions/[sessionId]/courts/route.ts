import { getActionSessionService } from "@/app/actions/action-context";
import { apiOk, withApiV1 } from "@/app/api/v1/_lib/http";
import { parseSessionBody, requireApiSessionOrganizer, type SessionRouteContext } from "@/app/api/v1/_lib/sessions";
import { z } from "zod";

const courtSizeSchema = z.union([z.literal(2), z.literal(3), z.literal(4)]);
const courtsBodySchema = z.object({ courtPlayerCounts: z.array(courtSizeSchema).min(1).max(32) });

export async function PATCH(request: Request, context: SessionRouteContext) {
  return withApiV1(async () => {
    const ids = await context.params;
    await requireApiSessionOrganizer(request, ids.groupId, ids.sessionId);
    const input = await parseSessionBody(request, courtsBodySchema, ids);
    return apiOk(await getActionSessionService().updateCourtConfig({
      sessionId: ids.sessionId,
      courtCount: input.courtPlayerCounts.length,
      courtPlayerCounts: input.courtPlayerCounts,
    }));
  });
}
