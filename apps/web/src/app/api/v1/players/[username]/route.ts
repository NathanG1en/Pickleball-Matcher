import { getActionRepository } from "@/app/actions/action-context";
import {
  ApiHttpError,
  apiOk,
  requireApiPlayer,
  withApiV1,
} from "@/app/api/v1/_lib/http";
import { eloToDupr, formatDupr } from "@/lib/domain/rating-display";
import { loadProfileInsights } from "@/lib/players/load-profile-insights";
import {
  canViewPortion,
  parseProfileVisibilitySettings,
} from "@/lib/privacy/profile-visibility";

export async function GET(
  request: Request,
  context: { params: Promise<{ username: string }> },
) {
  return withApiV1(async () => {
    const viewerAccountId = await requireApiPlayer(request);
    const { username: rawUsername } = await context.params;
    const username = decodeURIComponent(rawUsername).replace(/^@/, "").trim().toLowerCase();

    const repository = getActionRepository();
    const targetAccount = await repository.getPlayerAccountByUsername(username);
    if (!targetAccount) {
      throw new ApiHttpError(404, "not_found", "Player not found.");
    }

    const isOwner = viewerAccountId === targetAccount.id;
    const [groups, viewerGroups] = await Promise.all([
      repository.listAccountGroups(targetAccount.id),
      !isOwner ? repository.listAccountGroups(viewerAccountId) : Promise.resolve([]),
    ]);

    const targetGroupIds = new Set(groups.map((g) => g.id));
    const isGroupMember = Boolean(viewerGroups.some((g) => targetGroupIds.has(g.id)));
    const visibilitySettings = parseProfileVisibilitySettings(
      targetAccount.visibilitySettings,
      targetAccount.isPublic ?? true,
    );

    const canViewProfile =
      isOwner ||
      canViewPortion({
        portion: "profile",
        viewerAccountId,
        targetAccount,
        isGroupMember,
      });

    if (!canViewProfile) {
      const isRestrictedByGroup =
        visibilitySettings.profile === "group_members" && targetAccount.isPublic !== false;
      return apiOk({
        isOwner,
        canViewProfile: false as const,
        isRestrictedByGroup,
        player: {
          id: targetAccount.id,
          username: targetAccount.username,
          name: targetAccount.name,
        },
      });
    }

    const canViewRatingStats =
      isOwner ||
      canViewPortion({
        portion: "ratingStats",
        viewerAccountId,
        targetAccount,
        isGroupMember,
      });
    const canViewActivities =
      isOwner ||
      canViewPortion({
        portion: "activities",
        viewerAccountId,
        targetAccount,
        isGroupMember,
      });
    const canViewChemistry =
      isOwner ||
      canViewPortion({
        portion: "chemistry",
        viewerAccountId,
        targetAccount,
        isGroupMember,
      });
    const canViewGroups =
      isOwner ||
      canViewPortion({
        portion: "groups",
        viewerAccountId,
        targetAccount,
        isGroupMember,
      });

    const [history, bestPartner] = await Promise.all([
      canViewActivities || canViewRatingStats
        ? repository.listPlayerSessionHistory(targetAccount.id)
        : Promise.resolve([]),
      canViewChemistry
        ? repository.getBestPartner(targetAccount.id)
        : Promise.resolve(null),
    ]);

    const analytics =
      canViewActivities || canViewRatingStats || canViewChemistry
        ? await loadProfileInsights({
            repository,
            accountId: targetAccount.id,
            history,
            startingRating: targetAccount.initialRating,
            includeMatches: canViewActivities || canViewRatingStats,
            includeSynergies: canViewChemistry,
          })
        : null;

    const wins = history.reduce((total, session) => total + session.wins, 0);
    const losses = history.reduce((total, session) => total + session.losses, 0);
    const sessionCount = new Set(history.map((item) => item.sessionId)).size;
    const totalGames = wins + losses;
    const winRatePercent =
      totalGames > 0 ? Number(((wins / totalGames) * 100).toFixed(1)) : 0;

    const rating = targetAccount.rating ?? targetAccount.initialRating;

    return apiOk({
      isOwner,
      canViewProfile: true as const,
      isRestrictedByGroup: false,
      permissions: {
        canViewRatingStats,
        canViewActivities,
        canViewChemistry,
        canViewGroups,
      },
      player: {
        id: targetAccount.id,
        username: targetAccount.username,
        name: targetAccount.name,
        gender: targetAccount.gender ?? null,
        avatarColor: targetAccount.avatarColor ?? null,
        avatarIcon: targetAccount.avatarIcon ?? null,
        dupr: canViewRatingStats ? formatDupr(rating) : null,
        visibilityLabel:
          visibilitySettings.profile === "everyone"
            ? "Everyone"
            : visibilitySettings.profile === "group_members"
              ? "Group Members"
              : "Private",
      },
      stats: canViewRatingStats
        ? { sessionCount, wins, losses, winRatePercent }
        : null,
      bestPartner:
        canViewChemistry && bestPartner
          ? {
              username: bestPartner.username,
              synergyScore: bestPartner.synergyScore,
              matchesPlayed: bestPartner.matchesPlayed,
            }
          : null,
      history: canViewActivities
        ? history.map((item, idx) => {
            const prevRating =
              idx < history.length - 1
                ? history[idx + 1]!.rating
                : targetAccount.initialRating;
            return {
              sessionId: item.sessionId,
              groupId: item.groupId,
              groupName: item.groupName,
              sessionName: item.sessionName ?? null,
              sessionType: item.type ?? "regular",
              startedAt: item.startedAt.toISOString(),
              endedAt: null,
              wins: item.wins,
              losses: item.losses,
              ratingBefore: canViewRatingStats ? eloToDupr(prevRating) : 0,
              ratingAfter: canViewRatingStats ? eloToDupr(item.rating) : 0,
            };
          })
        : [],
      ratingMilestones:
        canViewRatingStats && analytics
          ? {
              peakDupr: analytics.insights.ratingMilestones.peakDupr,
              bestSessionGainDupr: analytics.insights.ratingMilestones.bestSessionGainDupr,
            }
          : null,
      dashboard:
        canViewRatingStats || canViewActivities
          ? {
              defaultRange: analytics?.dashboard.defaultRange,
              recentGames: canViewActivities ? analytics?.dashboard.recentGames ?? [] : [],
              ranges: canViewRatingStats ? analytics?.dashboard.ranges : undefined,
            }
          : null,
      matchups:
        canViewChemistry && analytics
          ? {
              topChemistryPartners: analytics.insights.topChemistryPartners,
              mostPlayedPartners: analytics.insights.mostPlayedPartners,
              rivals: analytics.insights.rivals,
            }
          : null,
      groups: canViewGroups
        ? groups.map((g) => ({
            id: g.id,
            name: g.name,
            playerCount: g.playerCount,
          }))
        : [],
    });
  });
}
