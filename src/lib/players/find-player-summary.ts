import { eloToDupr } from "@/lib/domain/rating-display";
import type { PlayerAccountRecord, PlayerGender } from "@/lib/domain/types";
import { canViewPortion } from "@/lib/privacy/profile-visibility";

/** The minimum-rating (DUPR) choices the Find Players filter offers, lowest first. */
export const FIND_PLAYER_RATING_THRESHOLDS = [3.0, 3.5, 4.0, 4.5] as const;

/**
 * What the Find Players page may send to the browser for one account. It holds only what the
 * card renders and what the filters match on, never credentials, email or preferences.
 */
export interface FindPlayerSummary {
  readonly id: string;
  readonly username: string;
  readonly name: string;
  /** Shown on the card and matched by the gender filter; null when the viewer may not see it. */
  readonly gender: PlayerGender | null;
  /** Exact rating (Elo) shown on the card; null when the viewer may not see it. */
  readonly rating: number | null;
  /**
   * The highest rating threshold this player meets, which the minimum-rating filter matches on.
   * 0 when they meet none or the viewer may not see their rating, so hidden ratings can't be
   * worked out by filtering.
   */
  readonly ratingBand: number;
}

export function ratingBandFor(rating: number): number {
  const dupr = eloToDupr(rating);
  let band = 0;
  for (const threshold of FIND_PLAYER_RATING_THRESHOLDS) {
    if (dupr >= threshold) band = threshold;
  }
  return band;
}

export function toFindPlayerSummary(
  account: PlayerAccountRecord,
  viewerAccountId: string | null | undefined,
  /** Accounts on a roster with the viewer, who may see "Group members" details. */
  groupMateIds: ReadonlySet<string>,
): FindPlayerSummary {
  const canView = (portion: "profile" | "ratingStats") =>
    canViewPortion({
      portion,
      viewerAccountId: viewerAccountId ?? null,
      targetAccount: account,
      isGroupMember: groupMateIds.has(account.id),
    });
  const showRating = canView("ratingStats");
  const rating = account.rating ?? account.initialRating;
  return {
    id: account.id,
    username: account.username,
    name: account.name,
    gender: canView("profile") ? (account.gender ?? null) : null,
    rating: showRating ? rating : null,
    ratingBand: showRating ? ratingBandFor(rating) : 0,
  };
}

export function toFindPlayerSummaries(
  accounts: readonly PlayerAccountRecord[],
  viewerAccountId: string | null | undefined,
  groupMateIds: ReadonlySet<string>,
): FindPlayerSummary[] {
  return accounts.map((account) => toFindPlayerSummary(account, viewerAccountId, groupMateIds));
}
