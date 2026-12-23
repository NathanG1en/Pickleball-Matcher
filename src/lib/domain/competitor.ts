/**
 * A competitor is the person a rating belongs to (#229). An account or a guest profile owns
 * one, and every roster row of that owner, in any group, shares it; a roster row with no
 * owner is its own competitor. `competitorKey` is the one place that decides who a roster
 * row is, for the rating replay and anything else that groups rows by person.
 */
export const accountCompetitorId = (accountId: string) => `cmp_a_${accountId}`;
export const guestCompetitorId = (guestAccountId: string) => `cmp_g_${guestAccountId}`;
export const rosterCompetitorId = (playerId: string) => `cmp_p_${playerId}`;

export interface CompetitorOwner {
  readonly id: string;
  readonly competitorId?: string | null;
  readonly accountId?: string | null;
  readonly guestAccountId?: string | null;
}

/** The stored competitor, or the one the owner would get (records built without a store). */
export function competitorKey(player: CompetitorOwner): string {
  if (player.competitorId) return player.competitorId;
  if (player.accountId) return accountCompetitorId(player.accountId);
  if (player.guestAccountId) return guestCompetitorId(player.guestAccountId);
  return rosterCompetitorId(player.id);
}
