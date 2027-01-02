import { getActionRepository } from "@/app/actions/action-context";
import { can } from "@/lib/auth/group-access";
import { formatDupr } from "@/lib/domain/rating-display";
import { ApiHttpError, apiOk, requireApiGroupAction, withApiV1 } from "@/app/api/v1/_lib/http";

export async function GET(
  request: Request,
  context: { params: Promise<{ groupId: string }> },
) {
  return withApiV1(async () => {
    const { groupId } = await context.params;
    const { access } = await requireApiGroupAction(request, groupId, "view_session");
    const repository = getActionRepository();
    const group = await repository.getGroup(groupId);
    if (!group) throw new ApiHttpError(404, "not_found", "Group not found.");

    const [players, organizers, sessions, canOrganize, canStartOpenPlay] = await Promise.all([
      repository.listPlayers(groupId),
      repository.listGroupOrganizers(groupId),
      repository.listSessions(groupId),
      can(access, "organize"),
      can(access, "start_open_play"),
    ]);

    const organizerByAccountId = new Map(organizers.map((o) => [o.accountId, o]));

    // Compute group leaderboard rank (qualified players sorted by rating descending)
    const rankedQualified = [...players]
      .filter((p) => p.ratedGamesPlayed >= 5)
      .sort((a, b) => b.rating - a.rating);
    const rankByPlayerId = new Map<string, number>();
    rankedQualified.forEach((p, idx) => rankByPlayerId.set(p.id, idx + 1));

    const activeSession = sessions.find((s) => s.status === "active") ?? null;
    const recentSessions = sessions.slice(0, 20).map((s) => ({
      id: s.id,
      name: s.name ?? null,
      type: s.type ?? "structured",
      status: s.status,
      courtCount: s.courtCount,
      currentRoundNumber: s.currentRoundNumber,
      startedAt: s.startedAt.toISOString(),
      endedAt: s.endedAt ? s.endedAt.toISOString() : null,
    }));

    return apiOk({
      group: {
        id: group.id,
        name: group.name,
        isPublic: group.isPublic,
        createdAt: group.createdAt.toISOString(),
      },
      permissions: {
        isHost: await access.isHost(),
        canOrganize: canOrganize.allowed,
        canManageRoster: canOrganize.allowed,
        canStartSession: canOrganize.allowed || canStartOpenPlay.allowed,
      },
      activeSession: activeSession
        ? {
            id: activeSession.id,
            name: activeSession.name ?? null,
            type: activeSession.type ?? "structured",
            courtCount: activeSession.courtCount,
            currentRoundNumber: activeSession.currentRoundNumber,
            startedAt: activeSession.startedAt.toISOString(),
          }
        : null,
      roster: players.map((p) => {
        const org = p.accountId ? organizerByAccountId.get(p.accountId) : undefined;
        return {
          id: p.id,
          name: p.name,
          username: p.username ?? org?.username ?? null,
          gender: p.gender ?? null,
          accountId: p.accountId ?? null,
          guestShareToken: p.guestShareToken ?? null,
          rating: p.rating,
          dupr: formatDupr(p.rating),
          ratedGamesPlayed: p.ratedGamesPlayed,
          avatarColor: p.avatarColor ?? null,
          avatarIcon: p.avatarIcon ?? null,
          pinned: p.pinned ?? false,
          isHost: org?.isHost ?? false,
          isOrganizer: Boolean(org),
          rank: rankByPlayerId.get(p.id) ?? null,
        };
      }),
      recentSessions,
    });
  });
}
