import "server-only";

import { can, getGroupAccess } from "@/app/actions/group-access";
import { getPollRepository } from "@/lib/polls/context";

/**
 * Verifies that `accountId` may read or override notification preferences for the requested
 * group or poll scope (#324). Global preferences (no groupId/pollId) are always allowed.
 */
export async function canAccessNotificationScope(
  accountId: string,
  scope: { readonly groupId?: string; readonly pollId?: string },
): Promise<boolean> {
  if (scope.pollId) {
    const pollRepo = getPollRepository();
    const poll = await pollRepo.getPoll(scope.pollId);
    if (!poll) return false;
    if (scope.groupId && poll.groupId !== scope.groupId) return false;
    if (await pollRepo.isAccountInAudience(scope.pollId, accountId)) return true;
    const access = await getGroupAccess(poll.groupId, { accountId });
    return (await can(access, "belong")).allowed;
  }

  if (scope.groupId) {
    const access = await getGroupAccess(scope.groupId, { accountId });
    return (await can(access, "belong")).allowed;
  }

  return true;
}
