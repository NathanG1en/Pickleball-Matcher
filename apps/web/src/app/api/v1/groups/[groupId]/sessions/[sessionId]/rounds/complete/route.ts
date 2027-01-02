import { getActionSessionService } from "@/app/actions/action-context";
import { apiOk, apiWriteRequest, parseJsonBody, withApiV1 } from "@/app/api/v1/_lib/http";
import { requireApiSessionOrganizer, type SessionRouteContext } from "@/app/api/v1/_lib/sessions";
import { z } from "zod";

const resultSchema = z.object({
  matchId: z.string().min(1),
  team1Score: z.number().int().min(0).max(99),
  team2Score: z.number().int().min(0).max(99),
  matchVersion: z.number().int().positive().optional(),
});
const completeRoundBodySchema = z.object({
  roundId: z.string().min(1),
  expectedVersion: z.number().int().positive().optional(),
  results: z.array(resultSchema).optional(),
});

export async function POST(request: Request, context: SessionRouteContext) {
  return withApiV1(async () => {
    const { groupId, sessionId } = await context.params;
    const body = completeRoundBodySchema.parse(await parseJsonBody(request));
    const { access } = await requireApiSessionOrganizer(request, groupId, sessionId, body.roundId);
    const round = await getActionSessionService().completeRound(
      body.roundId, body.expectedVersion, body.results, apiWriteRequest(request, access.accountId),
    );
    return apiOk({ round });
  });
}
