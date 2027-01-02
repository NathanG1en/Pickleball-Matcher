import { eloToDupr, formatDupr, getSkillTier } from "@/lib/domain/rating-display";
import type { GroupRepository, IdentityRepository } from "@/lib/domain/repositories";

/** What a shared guest profile shows and offers one viewer, on the web page and in the mobile app (#354). */

type GuestProfileRepository = Pick<
  GroupRepository,
  "getGuestAccountByShareToken" | "listGuestAccountGroups" | "getGuestAccountStats" | "listAccountGroups"
> &
  Pick<IdentityRepository, "getPlayerAccount">;

export async function loadGuestProfileView(
  repository: GuestProfileRepository,
  shareToken: string,
  viewerAccountId: string | null,
) {
  const guest = await repository.getGuestAccountByShareToken(shareToken);
  if (!guest) return null;
  const [guestGroups, stats, viewerGroups, viewerAccount] = await Promise.all([
    repository.listGuestAccountGroups(guest.id),
    repository.getGuestAccountStats(guest.id),
    viewerAccountId ? repository.listAccountGroups(viewerAccountId) : [],
    viewerAccountId ? repository.getPlayerAccount(viewerAccountId) : null,
  ]);
  const activeGroups = guestGroups.filter((g) => g.active);
  const activeGroupIds = new Set(activeGroups.map((g) => g.groupId));
  const viewerGroupIds = new Set(viewerGroups.map((g) => g.id));
  const organized = viewerGroups.filter((g) => g.isHost || g.isOrganizer);
  const totalGames = stats.wins + stats.losses;
  return {
    guest: {
      guestAccountId: guest.id,
      shareToken: guest.shareToken,
      name: guest.name,
      gender: guest.gender ?? null,
      dupr: formatDupr(guest.rating),
      skillTier: getSkillTier(eloToDupr(guest.rating)).name,
      groupCount: activeGroups.length,
    },
    stats: {
      sessionCount: stats.sessions,
      wins: stats.wins,
      losses: stats.losses,
      winRatePercent: totalGames > 0 ? Number(((stats.wins / totalGames) * 100).toFixed(1)) : 0,
    },
    viewerUsername: viewerAccount?.username ?? null,
    /** An organizer of a group the guest is on may pass the link along. */
    canShare: organized.some((g) => activeGroupIds.has(g.id)),
    sharedGroups: activeGroups.filter((g) => viewerGroupIds.has(g.groupId)).map((g) => ({ id: g.groupId, name: g.groupName })),
    organizableGroups: organized.filter((g) => !activeGroupIds.has(g.id)).map((g) => ({ id: g.id, name: g.name })),
  };
}
