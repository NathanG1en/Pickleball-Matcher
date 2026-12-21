import "server-only";

import { defaultDependencies, getActiveOrganizerSession, getActivePlayerAccountId } from "@/app/actions/action-context";
import { isWithinRevisionWindow, parseGroupOrganizerPermissions } from "@/lib/auth/group-permissions";
import type { DomainRepository } from "@/lib/domain/repositories";
import type { SessionRecord } from "@/lib/domain/types";

export const SESSION_REVISION_WINDOW_CLOSED_ERROR = "The editing window for this session has closed.";

export async function canReviseCompletedSession(
  repository: DomainRepository,
  groupId: string,
  session: Pick<SessionRecord, "endedAt">,
): Promise<{ allowed: boolean; reason: "window_closed" | "forbidden" | null }> {
  const accountId = await getActivePlayerAccountId();
  const isOrganizer = accountId ? await repository.isGroupOrganizer(groupId, accountId) : false;
  const organizerSession = await getActiveOrganizerSession();
  const hasOrgSession = organizerSession?.groupId === groupId;
  if (isOrganizer || hasOrgSession) return { allowed: true, reason: null };
  if (!accountId) return { allowed: false, reason: "forbidden" };

  const group = await repository.getGroup(groupId);
  if (!group) return { allowed: false, reason: "forbidden" };
  if (group.ownerAccountId === accountId) return { allowed: true, reason: null };

  const perms = parseGroupOrganizerPermissions(group.organizerPermissions);
  if (!perms.members_revise_session) return { allowed: false, reason: "forbidden" };

  const groupPlayers = await repository.listPlayers(groupId, { includeInactive: false });
  const isActiveMember = groupPlayers.some((p) => p.accountId === accountId && p.active);
  if (!isActiveMember) return { allowed: false, reason: "forbidden" };

  if (!isWithinRevisionWindow(session.endedAt, perms.members_revise_session_window_hours, defaultDependencies.now())) {
    return { allowed: false, reason: "window_closed" };
  }
  return { allowed: true, reason: null };
}
