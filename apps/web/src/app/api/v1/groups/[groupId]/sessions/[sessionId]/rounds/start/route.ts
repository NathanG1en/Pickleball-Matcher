import { z } from "zod";

import { getActionSessionService } from "@/app/actions/action-context";
import type { RoundProposal } from "@relly/core";
import {
  apiOk,
  parseJsonBody,
  requireApiGroupAction,
  withApiV1,
} from "@/app/api/v1/_lib/http";

const startRoundBodySchema = z.object({
  proposal: z.custom<RoundProposal>((v) => Boolean(v && typeof v === "object")),
  sessionVersion: z.number().int().positive().optional(),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ groupId: string; sessionId: string }> },
) {
  return withApiV1(async () => {
    const { groupId, sessionId } = await context.params;
    await requireApiGroupAction(request, groupId, "organize");
    const body = startRoundBodySchema.parse(await parseJsonBody(request));
    const round = await getActionSessionService().startRound(
      sessionId,
      body.proposal,
      body.sessionVersion,
    );
    return apiOk({ round }, 201);
  });
}
