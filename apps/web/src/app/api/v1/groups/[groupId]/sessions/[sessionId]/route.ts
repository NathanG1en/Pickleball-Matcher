import { defaultDependencies, getActionRepository, getSessionAdminService } from "@/app/actions/action-context";
import {
  ApiHttpError,
  apiOk,
  parseJsonBody,
  requireApiGroupAction,
  withApiV1,
} from "@/app/api/v1/_lib/http";
import { privateRatingFilter, readSessionViewer } from "@/app/api/v1/_lib/session-snapshot";
import {
  requireApiSessionOrganizer,
  serializeSessionPlayer,
  type SessionRouteContext,
} from "@/app/api/v1/_lib/sessions";
import { parseUiPreferences } from "@/lib/preferences/ui-preferences";
import { viewOpenPlaySession } from "@/lib/sessions/open-play-auto-close";
import { buildPairSynergies } from "@/lib/synergy/lineup";
import { updateSessionNameSchema } from "@/lib/validation/session";

export async function GET(request: Request, context: SessionRouteContext) {
  return withApiV1(async () => {
    const { groupId, sessionId } = await context.params;
    const { access, accountId } = await requireApiGroupAction(request, groupId, "view_session");
    const repository = getActionRepository();
    const stored = await repository.getSession(sessionId);
    if (!stored || stored.groupId !== groupId) {
      throw new ApiHttpError(404, "not_found", "Session not found.");
    }

    const isOpenPlay = stored.type === "open_play";
    const [group, players, attendance, startedRounds, games, allRequests, account] = await Promise.all([
      access.group(),
      repository.listPlayers(groupId, { includeInactive: true }),
      repository.listAttendance(sessionId),
      repository.listStartedRounds(sessionId),
      isOpenPlay ? repository.listSessionGames(sessionId) : Promise.resolve([]),
      isOpenPlay ? Promise.resolve([]) : repository.listPartnerRequests(sessionId),
      accountId ? repository.getPlayerAccount(accountId) : Promise.resolve(null),
    ]);

    // Like the web page, an open play session past the inactivity window is shown closed (#231).
    const session = isOpenPlay ? viewOpenPlaySession(stored, games, defaultDependencies.now()) : stored;
    const viewerInfo = await readSessionViewer(access, session, players);
    const visible = privateRatingFilter(players, accountId, viewerInfo.isMember);

    // Chemistry is shown only for the viewer's own team, so only their pairs leave the server.
    const accountIds = [...new Set(players.flatMap((player) => (player.accountId ? [player.accountId] : [])))];
    const synergies =
      !isOpenPlay && accountId && accountIds.length >= 2
        ? (await repository.listPairSynergies(accountIds)).filter(
            (pair) => pair.accountId1 === accountId || pair.accountId2 === accountId,
          )
        : [];

    const serializedPlayers = visible.players.map((player) => {
      const stripped = serializeSessionPlayer(player as typeof players[number]);
      return {
        ...stripped,
        rating: player.rating,
        initialRating: player.initialRating,
      };
    });

    return apiOk({
      groupName: group?.name ?? null,
      session,
      players: serializedPlayers,
      attendance,
      startedRounds: startedRounds.map((round) => ({
        ...round,
        matchPlayers: visible.matchPlayers(round.matchPlayers),
      })),
      viewer: {
        ...viewerInfo,
        canOrganize: viewerInfo.isOrganizer,
        canReviseCompletedSession: session.status === "completed" && viewerInfo.canRevise,
        uiPreferences: parseUiPreferences(account?.uiPreferences),
      },
      partnerRequests: viewerInfo.isOrganizer
        ? allRequests
        : allRequests.filter(
            (item) =>
              viewerInfo.playerId !== null &&
              [item.requesterPlayerId, item.partnerPlayerId].includes(viewerInfo.playerId),
          ),
      pairSynergies: buildPairSynergies(synergies),
      ...(isOpenPlay
        ? { games: games.map((game) => ({ ...game, matchPlayers: visible.matchPlayers(game.matchPlayers) })) }
        : {}),
    });
  });
}

/** Renames the session. */
export async function PATCH(request: Request, context: SessionRouteContext) {
  return withApiV1(async () => {
    const { groupId, sessionId } = await context.params;
    await requireApiSessionOrganizer(request, groupId, sessionId);
    const { name } = updateSessionNameSchema.pick({ name: true }).parse(await parseJsonBody(request));
    const renamed = await getSessionAdminService().rename(groupId, sessionId, name);
    return apiOk({ renamed, name });
  });
}

export async function DELETE(request: Request, context: SessionRouteContext) {
  return withApiV1(async () => {
    const { groupId, sessionId } = await context.params;
    await requireApiSessionOrganizer(request, groupId, sessionId);
    await getSessionAdminService().delete(groupId, sessionId);
    return apiOk({ deleted: true as const });
  });
}
