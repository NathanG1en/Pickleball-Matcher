import "server-only";

import {
  getActionRepository,
  getActiveGuestPlayerId,
  getActiveOrganizerSession,
  getActivePlayerAccountId,
} from "@/app/actions/action-context";
import type { PlayerRecord } from "@/lib/domain/types";

/**
 * Whether the current visitor may watch a session of this group. It is the rule the live
 * session page applies: an organizer (account or organizer session), an active member, or
 * an active guest member of the group. Poll endpoints use it so they never reveal more than
 * the page itself would (#219).
 *
 * Pass the group's roster when it is already loaded; it must include at least every active player.
 */
export async function canViewGroupSession(
  groupId: string,
  roster?: readonly PlayerRecord[],
): Promise<boolean> {
  const repository = getActionRepository();
  const [accountId, guestPlayerId, organizerSession] = await Promise.all([
    getActivePlayerAccountId(),
    getActiveGuestPlayerId(groupId),
    getActiveOrganizerSession(),
  ]);
  if (organizerSession && organizerSession.groupId === groupId) return true;
  if (!accountId && !guestPlayerId) return false;

  const players = roster ?? (await repository.listPlayers(groupId, { includeInactive: true }));
  if (accountId && players.some((player) => player.accountId === accountId && player.active)) return true;
  if (guestPlayerId && players.some((player) => player.id === guestPlayerId && player.active)) return true;
  return Boolean(accountId && (await repository.isGroupOrganizer(groupId, accountId)));
}
