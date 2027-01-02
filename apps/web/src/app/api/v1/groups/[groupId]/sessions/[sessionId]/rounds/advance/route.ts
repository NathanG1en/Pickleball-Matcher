import { getActionSessionService } from "@/app/actions/action-context";
import { apiOk, apiWriteRequest, parseJsonBody, withApiV1 } from "@/app/api/v1/_lib/http";
import { lineupSchema, proposalFromLineup, requireApiSessionOrganizer, type SessionRouteContext } from "@/app/api/v1/_lib/sessions";
import { z } from "zod";

const resultSchema = z.object({
  matchId: z.string().min(1),
  team1Score: z.number().int().min(0).max(99),
  team2Score: z.number().int().min(0).max(99),
  matchVersion: z.number().int().positive().optional(),
});
const advanceBodySchema = z.object({
  roundId: z.string().min(1),
  roundVersion: z.number().int().positive().optional(),
  sessionVersion: z.number().int().positive().optional(),
  results: z.array(resultSchema).default([]),
  proposal: lineupSchema.optional(),
});

/** Saves the round's scores, completes it and starts the next one, all or nothing. */
export async function POST(request: Request, context: SessionRouteContext) {
  return withApiV1(async () => {
    const { groupId, sessionId } = await context.params;
    const body = advanceBodySchema.parse(await parseJsonBody(request));
    const { access } = await requireApiSessionOrganizer(request, groupId, sessionId, body.roundId);
    return apiOk(await getActionSessionService().saveAndStartNextRound({
      sessionId,
      roundId: body.roundId,
      results: body.results,
      nextProposal: body.proposal ? proposalFromLineup(body.proposal) : undefined,
      seed: body.proposal?.seed,
      expectedSessionVersion: body.sessionVersion,
      expectedRoundVersion: body.roundVersion,
      request: apiWriteRequest(request, access.accountId),
    }), 201);
  });
}
