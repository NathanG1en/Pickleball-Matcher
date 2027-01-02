import { defaultDependencies, getActionRepository, getSessionAdminService } from "@/app/actions/action-context";
import {
  ApiHttpError,
  apiOk,
  parseJsonBody,
  requireApiGroupAction,
  withApiV1,
} from "@/app/api/v1/_lib/http";
import { privateRatingFilter, readSessionViewer } from "@/app/api/v1/_lib/session-snapshot";
import { viewOpenPlaySession } from "@/lib/sessions/open-play-auto-close";
import { updateSessionNameSchema } from "@/lib/validation/session";

type SessionContext = { params: Promise<{ groupId: string; sessionId: string }> };

export async function GET(request: Request, context: SessionContext) {
  return withApiV1(async () => {
    const { groupId, sessionId } = await context.params;
    const { access, accountId } = await requireApiGroupAction(request, groupId, "view_session");
    const repository = getActionRepository();
    const stored = await repository.getSession(sessionId);
    if (!stored || stored.groupId !== groupId) {
      throw new ApiHttpError(404, "not_found", "Session not found.");
    }

    const isOpenPlay = stored.type === "open_play";
    const [group, players, attendance, startedRounds, games] = await Promise.all([
      access.group(),
      repository.listPlayers(groupId, { includeInactive: true }),
      repository.listAttendance(sessionId),
      repository.listStartedRounds(sessionId),
      isOpenPlay ? repository.listSessionGames(sessionId) : Promise.resolve([]),
    ]);
    // Like the web page, one past the inactivity window is shown closed (#231).
    const session = isOpenPlay ? viewOpenPlaySession(stored, games, defaultDependencies.now()) : stored;
    const viewer = await readSessionViewer(access, session, players);
    const visible = privateRatingFilter(players, accountId, viewer.isMember);

    return apiOk({
      session,
      groupName: group?.name ?? null,
      viewer,
      players: visible.players,
      attendance,
      startedRounds: startedRounds.map((round) => ({ ...round, matchPlayers: visible.matchPlayers(round.matchPlayers) })),
      ...(isOpenPlay
        ? { games: games.map((game) => ({ ...game, matchPlayers: visible.matchPlayers(game.matchPlayers) })) }
        : {}),
    });
  });
}

export async function PATCH(request: Request, context: SessionContext) {
  return withApiV1(async () => {
    const { groupId, sessionId } = await context.params;
    await requireApiGroupAction(request, groupId, "organize");
    const { name } = updateSessionNameSchema.pick({ name: true }).parse(await parseJsonBody(request));
    const renamed = await getSessionAdminService().rename(groupId, sessionId, name);
    return apiOk({ renamed });
  });
}

export async function DELETE(request: Request, context: SessionContext) {
  return withApiV1(async () => {
    const { groupId, sessionId } = await context.params;
    await requireApiGroupAction(request, groupId, "organize");
    await getSessionAdminService().delete(groupId, sessionId);
    return apiOk({ deleted: true });
  });
}
