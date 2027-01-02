import { getActionRepository, getSessionAdminService, defaultDependencies } from "@/app/actions/action-context";
import {
  ApiHttpError,
  apiOk,
  requireApiGroupAction,
  withApiV1,
} from "@/app/api/v1/_lib/http";
import {
  parseSessionBody,
  requireApiSessionOrganizer,
  serializeSessionPlayer,
  type SessionRouteContext,
} from "@/app/api/v1/_lib/sessions";
import { can } from "@/lib/auth/group-access";
import { parseUiPreferences } from "@/lib/preferences/ui-preferences";
import { buildPairSynergies } from "@/lib/synergy/lineup";
import { updateSessionNameSchema } from "@relly/core/validation/session";

export async function GET(request: Request, context: SessionRouteContext) {
  return withApiV1(async () => {
    const { groupId, sessionId } = await context.params;
    const { access, accountId } = await requireApiGroupAction(request, groupId, "view_session");
    const repository = getActionRepository();
    const session = await repository.getSession(sessionId);
    if (!session || session.groupId !== groupId) {
      throw new ApiHttpError(404, "not_found", "Session not found.");
    }
    const isOpenPlay = session.type === "open_play";

    const [group, players, attendance, startedRounds, sessionGames, allRequests, account, viewer, canOrganize, revise] =
      await Promise.all([
        access.group(),
        access.roster(),
        repository.listAttendance(sessionId),
        repository.listStartedRounds(sessionId),
        isOpenPlay ? repository.listSessionGames(sessionId) : Promise.resolve([]),
        isOpenPlay ? Promise.resolve([]) : repository.listPartnerRequests(sessionId),
        accountId ? repository.getPlayerAccount(accountId) : Promise.resolve(null),
        access.actingPlayer(),
        access.isOrganizer(),
        can(access, "revise_completed_session", { endedAt: session.endedAt, now: defaultDependencies.now() }),
      ]);

    // Chemistry is shown only for the viewer's own team, so only their pairs leave the server.
    const accountIds = [...new Set(players.flatMap((player) => (player.accountId ? [player.accountId] : [])))];
    const synergies = !isOpenPlay && accountId && accountIds.length >= 2
      ? (await repository.listPairSynergies(accountIds)).filter(
          (pair) => pair.accountId1 === accountId || pair.accountId2 === accountId,
        )
      : [];

    return apiOk({
      groupName: group?.name ?? null,
      session,
      players: players.map(serializeSessionPlayer),
      attendance,
      startedRounds,
      viewer: {
        playerId: viewer?.id ?? null,
        canOrganize,
        canReviseCompletedSession: session.status === "completed" && revise.allowed,
        uiPreferences: parseUiPreferences(account?.uiPreferences),
      },
      partnerRequests: canOrganize
        ? allRequests
        : allRequests.filter((item) => viewer && [item.requesterPlayerId, item.partnerPlayerId].includes(viewer.id)),
      pairSynergies: buildPairSynergies(synergies),
      ...(isOpenPlay ? { games: sessionGames } : {}),
    });
  });
}

/** Renames the session. */
export async function PATCH(request: Request, context: SessionRouteContext) {
  return withApiV1(async () => {
    const ids = await context.params;
    await requireApiSessionOrganizer(request, ids.groupId, ids.sessionId);
    const { name } = await parseSessionBody(request, updateSessionNameSchema, ids);
    await getSessionAdminService().rename(ids.groupId, ids.sessionId, name);
    return apiOk({ name });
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
