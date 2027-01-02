import { getActionSessionService } from "@/app/actions/action-context";
import { apiOk, parseJsonBody, withApiV1 } from "@/app/api/v1/_lib/http";
import { requireApiSessionOrganizer, type SessionRouteContext } from "@/app/api/v1/_lib/sessions";
import { z } from "zod";

const reshuffleBodySchema = z.object({
  roundId: z.string().min(1),
  seed: z.number().int().min(0).max(0xffff_ffff).optional(),
  temperature: z.number().min(0).max(2).optional(),
});

/** Takes the round in progress back and proposes other matchups for it. */
export async function POST(request: Request, context: SessionRouteContext) {
  return withApiV1(async () => {
    const { groupId, sessionId } = await context.params;
    const body = reshuffleBodySchema.parse(await parseJsonBody(request));
    await requireApiSessionOrganizer(request, groupId, sessionId, body.roundId);
    const proposal = await getActionSessionService().reshuffleRound(sessionId, body.seed, body.temperature);
    return apiOk({ proposal });
  });
}
