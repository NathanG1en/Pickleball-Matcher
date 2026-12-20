import type { PlayerRecord } from "@/lib/domain/types";
import { parseProfileVisibilitySettings } from "@/lib/privacy/profile-visibility";

export type RosterSortOption =
  | "name_asc"
  | "name_desc"
  | "rating_desc"
  | "rating_asc"
  | "games_desc"
  | "games_asc";

export const ROSTER_SORT_OPTIONS: { value: RosterSortOption; label: string }[] = [
  { value: "name_asc", label: "Name (A–Z)" },
  { value: "name_desc", label: "Name (Z–A)" },
  { value: "rating_desc", label: "Rating (High–Low)" },
  { value: "rating_asc", label: "Rating (Low–High)" },
  { value: "games_desc", label: "Most Games" },
  { value: "games_asc", label: "Least Games" },
];

export function canViewGroupPlayerDetails(
  player: PlayerRecord,
  currentAccountId?: string | null,
  isGroupMember = true,
): boolean {
  if (!player.accountId) {
    return true;
  }
  if (currentAccountId && currentAccountId === player.accountId) {
    return true;
  }
  const visibility = parseProfileVisibilitySettings(player.visibilitySettings, player.isPublic ?? true);
  if (player.isPublic === false || visibility.profile === "only_you" || visibility.ratingStats === "only_you") {
    return false;
  }
  if ((visibility.profile === "group_members" || visibility.ratingStats === "group_members") && !isGroupMember) {
    return false;
  }
  return true;
}

export function createRosterSortComparator(
  sortOption: RosterSortOption,
  canView: (player: PlayerRecord) => boolean,
): (a: PlayerRecord, b: PlayerRecord) => number {
  const byName = (a: PlayerRecord, b: PlayerRecord) =>
    a.name.localeCompare(b.name, undefined, { sensitivity: "base" });

  return (a, b) => {
    switch (sortOption) {
      case "name_asc":
        return byName(a, b);
      case "name_desc":
        return byName(b, a);
      case "rating_desc":
      case "rating_asc":
      case "games_desc":
      case "games_asc": {
        const aCan = canView(a);
        const bCan = canView(b);
        if (!aCan && !bCan) return byName(a, b);
        if (!aCan) return 1;
        if (!bCan) return -1;
        if (sortOption === "rating_desc") return b.rating - a.rating || byName(a, b);
        if (sortOption === "rating_asc") return a.rating - b.rating || byName(a, b);
        if (sortOption === "games_desc") {
          return (b.ratedGamesPlayed ?? 0) - (a.ratedGamesPlayed ?? 0) || byName(a, b);
        }
        return (a.ratedGamesPlayed ?? 0) - (b.ratedGamesPlayed ?? 0) || byName(a, b);
      }
      default:
        return byName(a, b);
    }
  };
}
