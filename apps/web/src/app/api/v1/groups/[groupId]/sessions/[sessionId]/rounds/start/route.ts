import { getActionSessionService } from "@/app/actions/action-context";
import { apiOk, parseJsonBody, withApiV1 } from "@/app/api/v1/_lib/http";
import { lineupSchema, proposalFromLineup, requireApiSessionOrganizer, type SessionRouteContext } from "@/app/api/v1/_lib/sessions";
import { z } from "zod";

const startRoundBodySchema = z.object({
  proposal: lineupSchema,
  sessionVersion: z.number().int().positive().optional(),
});

export async function POST(request: Request, context: SessionRouteContext) {
  return withApiV1(async () => {
    const { groupId, sessionId } = await context.params;
    await requireApiSessionOrganizer(request, groupId, sessionId);
    const body = startRoundBodySchema.parse(await parseJsonBody(request));
    const round = await getActionSessionService().startRound(
      sessionId,
      proposalFromLineup(body.proposal),
      body.sessionVersion,
    );
    return apiOk({ round }, 201);
  });
}
