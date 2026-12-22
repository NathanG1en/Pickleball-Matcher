import "server-only";

import { can, getGroupAccess } from "@/app/actions/group-access";
import type { PlayerRecord } from "@/lib/domain/types";

/**
 * Whether the current visitor may watch a session of this group: an organizer, an active
 * member, or an active guest member (the `view_session` rule, #226). It is the rule the live
 * session page applies, so poll endpoints never reveal more than the page would (#219).
 *
 * Pass the group's roster when it is already loaded; it must include at least every active player.
 */
export async function canViewGroupSession(
  groupId: string,
  roster?: readonly PlayerRecord[],
): Promise<boolean> {
  return (await can(await getGroupAccess(groupId, { roster }), "view_session")).allowed;
}
