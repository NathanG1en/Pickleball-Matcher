import "server-only";

import { defaultDependencies } from "@/app/actions/action-context";
import { can, getGroupAccess } from "@/app/actions/group-access";
import type { SessionRecord } from "@/lib/domain/types";

export { SESSION_REVISION_WINDOW_CLOSED_ERROR } from "@/lib/domain/open-play-service";

/**
 * Whether the current visitor may log, edit or delete games in an ended session: organizers,
 * and active account members when the group allows it, within its revision window (#226).
 */
export async function canReviseCompletedSession(
  groupId: string,
  session: Pick<SessionRecord, "endedAt">,
): Promise<{ allowed: boolean; reason: "window_closed" | "forbidden" | null }> {
  return can(await getGroupAccess(groupId), "revise_completed_session", {
    endedAt: session.endedAt,
    now: defaultDependencies.now(),
  });
}
