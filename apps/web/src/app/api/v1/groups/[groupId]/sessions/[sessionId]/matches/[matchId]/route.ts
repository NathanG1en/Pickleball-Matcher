import { z } from "zod";

import { defaultDependencies, getActionSessionService } from "@/app/actions/action-context";
import { apiOk, parseJsonBody, withApiV1 } from "@/app/api/v1/_lib/http";
import { requireApiMatchEditor } from "@/app/api/v1/_lib/sessions";

type MatchRouteContext = { params: Promise<{ groupId: string; sessionId: string; matchId: string }> };

const resultBodySchema = z.object({
  team1Score: z.number().int().min(0).max(99),
  team2Score: z.number().int().min(0).max(99),
  matchVersion: z.number().int().positive().optional(),
});

/** Records or corrects one game's result. */
export async function PATCH(request: Request, context: MatchRouteContext) {
  return withApiV1(async () => {
    const ids = await context.params;
    await requireApiMatchEditor(request, ids, "Only organizers can edit match results.", defaultDependencies.now());
    const body = resultBodySchema.parse(await parseJsonBody(request));
    const match = await getActionSessionService().recordResult({ matchId: ids.matchId, ...body }, { groupId: ids.groupId });
    return apiOk({ match });
  });
}

/** Cancels one game and the rating changes from it. */
export async function DELETE(request: Request, context: MatchRouteContext) {
  return withApiV1(async () => {
    const ids = await context.params;
    await requireApiMatchEditor(request, ids, "Only organizers can cancel matches.", defaultDependencies.now());
    return apiOk({ match: await getActionSessionService().cancelMatch(ids.matchId, { groupId: ids.groupId }) });
  });
}
