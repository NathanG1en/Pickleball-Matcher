import { getActionSessionService } from "@/app/actions/action-context";
import { apiOk, parseJsonBody, withApiV1 } from "@/app/api/v1/_lib/http";
import { requireApiSessionOrganizer, type SessionRouteContext } from "@/app/api/v1/_lib/sessions";
import { z } from "zod";

const proposeBodySchema = z.object({
  seed: z.number().int().optional(),
  temperature: z.number().min(0).max(2).optional(),
});

export async function POST(request: Request, context: SessionRouteContext) {
  return withApiV1(async () => {
    const { groupId, sessionId } = await context.params;
    const { session } = await requireApiSessionOrganizer(request, groupId, sessionId);
    const body = proposeBodySchema.parse(await parseJsonBody(request));
    const proposal = await getActionSessionService().proposeRoundForSession(session, body.seed, body.temperature);
    return apiOk({ proposal });
  });
}
