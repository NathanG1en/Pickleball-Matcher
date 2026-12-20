import { eloToDupr } from "@/lib/domain/rating-display";
import type { PlayerAccountRecord, PlayerGender } from "@/lib/domain/types";
import { parseProfileVisibilitySettings } from "@/lib/privacy/profile-visibility";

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
  /** Whether the viewer may see this player's gender and rating on the card. */
  readonly showDetails: boolean;
  /** Shown on the card; null when the viewer may not see details. */
  readonly gender: PlayerGender | null;
  /** Exact rating (Elo) shown on the card; null when the viewer may not see details. */
  readonly rating: number | null;
  /** What the gender filter matches on. */
  readonly filterGender: PlayerGender | null;
  /**
   * The highest rating threshold this player meets (0 when none). The minimum-rating filter
   * keeps a player exactly when their DUPR is at least the chosen threshold, which is the same
   * as this band being at least that threshold, so the exact rating never has to be sent.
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
): FindPlayerSummary {
  const isSelf = Boolean(viewerAccountId && viewerAccountId === account.id);
  const visibility = parseProfileVisibilitySettings(account.visibilitySettings, account.isPublic ?? true);
  const showDetails = isSelf || visibility.profile !== "only_you";
  const rating = account.rating ?? account.initialRating;
  return {
    id: account.id,
    username: account.username,
    name: account.name,
    showDetails,
    gender: showDetails ? (account.gender ?? null) : null,
    rating: showDetails ? rating : null,
    filterGender: account.gender ?? null,
    ratingBand: ratingBandFor(rating),
  };
}

export function toFindPlayerSummaries(
  accounts: readonly PlayerAccountRecord[],
  viewerAccountId: string | null | undefined,
): FindPlayerSummary[] {
  return accounts.map((account) => toFindPlayerSummary(account, viewerAccountId));
}
