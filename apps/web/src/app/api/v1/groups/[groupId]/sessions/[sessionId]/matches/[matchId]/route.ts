import { defaultDependencies, getActionSessionService } from "@/app/actions/action-context";
import { apiOk, apiWriteRequest, parseJsonBody, withApiV1 } from "@/app/api/v1/_lib/http";
import { requireApiMatchEditor } from "@/app/api/v1/_lib/sessions";
import { singleMatchResultSchema } from "@/lib/validation/results";

type MatchRouteContext = { params: Promise<{ groupId: string; sessionId: string; matchId: string }> };

/** Records or corrects one game's result. */
export async function PATCH(request: Request, context: MatchRouteContext) {
  return withApiV1(async () => {
    const ids = await context.params;
    const accountId = await requireApiMatchEditor(request, ids, "Only organizers can edit match results.", defaultDependencies.now());
    const raw = (await parseJsonBody(request)) as Record<string, unknown>;
    const input = singleMatchResultSchema.parse({ ...raw, matchId: ids.matchId });
    const match = await getActionSessionService().recordResult(
      input, { groupId: ids.groupId }, apiWriteRequest(request, accountId),
    );
    return apiOk({ match });
  });
}

/** Cancels one game and the rating changes from it. */
export async function DELETE(request: Request, context: MatchRouteContext) {
  return withApiV1(async () => {
    const ids = await context.params;
    await requireApiMatchEditor(request, ids, "Only organizers can cancel matches.", defaultDependencies.now());
    const match = await getActionSessionService().cancelMatch(ids.matchId, { groupId: ids.groupId });
    return apiOk({ match });
  });
}
