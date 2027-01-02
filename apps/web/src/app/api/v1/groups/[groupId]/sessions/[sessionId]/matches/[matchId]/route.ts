import { defaultDependencies, getActionRepository, getActionSessionService } from "@/app/actions/action-context";
import { SESSION_REVISION_WINDOW_CLOSED_ERROR } from "@/app/actions/session-revision";
import {
  ApiHttpError,
  apiOk,
  parseJsonBody,
  requireApiGroupAction,
  withApiV1,
} from "@/app/api/v1/_lib/http";
import { can } from "@/lib/auth/group-access";
import { singleMatchResultSchema } from "@/lib/validation/results";

type MatchContext = { params: Promise<{ groupId: string; sessionId: string; matchId: string }> };

/**
 * One game of a session with rounds: organizers change it while the session runs, and those who
 * may revise the session change it once it has ended, as the web actions in results.ts do.
 */
async function requireMatchChange(
  request: Request,
  { groupId, sessionId, matchId }: Awaited<MatchContext["params"]>,
  forbidden: string,
) {
  const { access, accountId } = await requireApiGroupAction(request, groupId, "view_session");
  const repository = getActionRepository();
  const match = await repository.getMatch(matchId);
  const round = match ? await repository.getRound(match.roundId) : null;
  const session = round?.sessionId === sessionId ? await repository.getSession(sessionId) : null;
  if (!match || !session || session.groupId !== groupId) throw new ApiHttpError(404, "not_found", "Match not found.");

  const decision = session.status === "completed"
    ? await can(access, "revise_completed_session", { endedAt: session.endedAt, now: defaultDependencies.now() })
    : await can(access, "organize");
  if (decision.allowed) return match;
  if (!accountId) throw new ApiHttpError(401, "unauthorized", "Sign in required.");
  throw new ApiHttpError(
    403, "not_allowed", decision.reason === "window_closed" ? SESSION_REVISION_WINDOW_CLOSED_ERROR : forbidden,
  );
}

export async function PATCH(request: Request, context: MatchContext) {
  return withApiV1(async () => {
    const params = await context.params;
    const current = await requireMatchChange(request, params, "Only organizers can edit match results.");
    const raw = (await parseJsonBody(request)) as Record<string, unknown>;
    const input = singleMatchResultSchema.parse({ ...raw, matchId: params.matchId });
    const match = await getActionSessionService().recordResult(
      { ...input, matchVersion: input.matchVersion ?? current.version },
      { groupId: params.groupId },
    );
    return apiOk({ match });
  });
}

/** Cancels the game: it stays in its round without a result. */
export async function DELETE(request: Request, context: MatchContext) {
  return withApiV1(async () => {
    const params = await context.params;
    await requireMatchChange(request, params, "Only organizers can cancel matches.");
    const match = await getActionSessionService().cancelMatch(params.matchId, { groupId: params.groupId });
    return apiOk({ match });
  });
}
