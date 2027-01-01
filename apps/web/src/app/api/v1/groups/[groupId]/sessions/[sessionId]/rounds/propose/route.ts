import { z } from "zod";

import { getActionSessionService } from "@/app/actions/action-context";
import {
  apiOk,
  parseJsonBody,
  requireApiGroupAction,
  withApiV1,
} from "@/app/api/v1/_lib/http";

const proposeBodySchema = z.object({
  seed: z.number().int().optional(),
  temperature: z.number().min(0).max(2).optional(),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ groupId: string; sessionId: string }> },
) {
  return withApiV1(async () => {
    const { groupId, sessionId } = await context.params;
    await requireApiGroupAction(request, groupId, "organize");
    const body = proposeBodySchema.parse(await parseJsonBody(request));
    const proposal = await getActionSessionService().proposeRound(
      sessionId,
      body.seed,
      body.temperature,
    );
    return apiOk({ proposal });
  });
}
