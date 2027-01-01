import "server-only";

import {
  getActionRepository,
  getActiveGuestPlayerId,
  getActivePlayerAccountId,
} from "@/app/actions/action-context";
import { can, GroupAccess, type GroupAction, type GroupDecision } from "@/lib/auth/group-access";
import type { GroupRecord, PlayerRecord } from "@/lib/domain/types";

export { can, type GroupAction, type GroupDecision };

/**
 * What the current visitor is to a group (#226): the signed-in account and this device's
 * guest player, checked against the policy in lib/auth/group-access.ts. Pass the group,
 * roster or account when already loaded (a roster must include every active player).
 */
export async function getGroupAccess(
  groupId: string,
  loaded: {
    group?: GroupRecord | null;
    roster?: readonly PlayerRecord[];
    /** The signed-in account when the caller already resolved it (saves the session lookup). */
    accountId?: string | null;
  } = {},
): Promise<GroupAccess> {
  const accountId = loaded.accountId !== undefined ? loaded.accountId : await getActivePlayerAccountId();
  return new GroupAccess(
    getActionRepository(),
    groupId,
    { accountId, guestPlayerId: () => getActiveGuestPlayerId(groupId) },
    loaded,
  );
}

/** Whether the current visitor may do `action` in the group. */
export async function canInGroup(
  groupId: string,
  action: GroupAction,
  context?: Parameters<typeof can>[2],
): Promise<GroupDecision> {
  return can(await getGroupAccess(groupId), action, context);
}
