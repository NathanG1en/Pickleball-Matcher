import type { GroupOrganizerRecord, PlayerRecord } from "@/lib/domain/types";
import { getGroupLeaderboardRankMap } from "@/lib/domain/leaderboard";
import { formatDupr } from "@/lib/domain/rating-display";
import { canViewGroupPlayerDetails } from "@/lib/players/roster-helpers";

export interface RosterViewer {
  readonly accountId: string | null;
  readonly isMember: boolean;
  readonly isOrganizer: boolean;
}

/**
 * Roster rows for one viewer. A rating and gender the player hides are left out, and guest
 * profile links and edit details go to organizers only.
 */
export function serializeRoster(
  players: readonly PlayerRecord[],
  organizers: readonly GroupOrganizerRecord[],
  viewer: RosterViewer,
) {
  const organizerByAccountId = new Map(organizers.map((organizer) => [organizer.accountId, organizer]));
  const ranks = getGroupLeaderboardRankMap(players);
  return players.map((player) => {
    const organizer = player.accountId ? organizerByAccountId.get(player.accountId) : undefined;
    const showDetails = canViewGroupPlayerDetails(player, viewer.accountId, viewer.isMember);
    const isGuest = !player.accountId;
    return {
      id: player.id,
      name: player.name,
      username: player.username ?? organizer?.username ?? null,
      gender: showDetails ? player.gender ?? null : null,
      accountId: player.accountId ?? null,
      rating: showDetails ? player.rating : null,
      dupr: showDetails ? formatDupr(player.rating) : null,
      ratedGamesPlayed: player.ratedGamesPlayed,
      avatarColor: player.avatarColor ?? null,
      avatarIcon: player.avatarIcon ?? null,
      pinned: player.pinned ?? false,
      isHost: organizer?.isHost ?? false,
      isOrganizer: Boolean(organizer),
      rank: ranks.get(player.id) ?? null,
      guest:
        isGuest && viewer.isOrganizer
          ? {
              guestAccountId: player.guestAccountId ?? null,
              shareToken: player.guestShareToken ?? null,
              initialRating: player.initialRating,
              initialRatingEdited: player.initialRatingEdited ?? false,
            }
          : null,
    };
  });
}
