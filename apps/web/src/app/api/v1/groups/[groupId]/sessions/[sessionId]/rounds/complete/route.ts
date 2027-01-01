import { z } from "zod";

import { getActionSessionService } from "@/app/actions/action-context";
import {
  apiOk,
  parseJsonBody,
  requireApiGroupAction,
  withApiV1,
} from "@/app/api/v1/_lib/http";

const completeRoundBodySchema = z.object({
  roundId: z.string().min(1),
  expectedVersion: z.number().int().positive().optional(),
  results: z
    .array(
      z.object({
        matchId: z.string().min(1),
        team1Score: z.number().int().min(0).max(99),
        team2Score: z.number().int().min(0).max(99),
      }),
    )
    .optional(),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ groupId: string; sessionId: string }> },
) {
  return withApiV1(async () => {
    const { groupId } = await context.params;
    await requireApiGroupAction(request, groupId, "organize");
    const body = completeRoundBodySchema.parse(await parseJsonBody(request));
    const round = await getActionSessionService().completeRound(
      body.roundId,
      body.expectedVersion,
      body.results,
    );
    return apiOk({ round });
  });
}
