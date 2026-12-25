import { actorOf, can, GroupAccess, type GroupAction } from "@/lib/auth/group-access";
import { notAllowed, notFound } from "@/lib/domain/errors";
import { SESSION_REVISION_WINDOW_CLOSED_ERROR, type OpenPlayService } from "@/lib/domain/open-play-service";
import type { DomainRepository } from "@/lib/domain/repositories";
import type { SessionAdminService } from "@/lib/domain/session-admin-service";
import type { SessionService } from "@/lib/domain/session-service";
import type { SessionRecord } from "@/lib/domain/types";
import { viewOpenPlaySession } from "@/lib/sessions/open-play-auto-close";

/** What the route hands the tools. The account always comes from the connection, never from input. */
export interface ToolDependencies {
  readonly accountId: string;
  readonly connectionId: string;
  readonly repository: DomainRepository;
  readonly sessions: SessionService;
  /** The same service inside an open transaction. */
  sessionsOn(repository: DomainRepository): SessionService;
  readonly sessionAdmin: SessionAdminService;
  readonly openPlay: OpenPlayService;
  now(): Date;
  nextRecordId(prefix: string): string;
  /** Refreshes the pages that show this session. */
  changed(groupId: string, session?: SessionRecord): void;
}

/**
 * Loads what a tool names and checks the caller against the group rules (#226) first. Someone
 * outside the group gets "not found", so an id never confirms that a group or session exists.
 */
export class ToolContext {
  constructor(readonly deps: ToolDependencies) {}

  async group(groupId: string, action: GroupAction = "belong"): Promise<GroupAccess> {
    const access = new GroupAccess(this.deps.repository, groupId, actorOf(this.deps.accountId));
    if (!(await access.group()) || !(await can(access, "belong")).allowed) notFound("Group not found.");
    if (action !== "belong" && !(await can(access, action)).allowed) {
      notAllowed("Only this group's host and organizers can do that.");
    }
    return access;
  }

  /** A session the caller may see, as pages show it: open play past its idle limit reads as ended. */
  async session(sessionId: string, action: GroupAction = "belong"): Promise<{ session: SessionRecord; access: GroupAccess }> {
    const stored = await this.deps.repository.getSession(sessionId);
    if (!stored) notFound("Session not found.");
    const access = new GroupAccess(this.deps.repository, stored.groupId, actorOf(this.deps.accountId));
    if (!(await can(access, "belong")).allowed) notFound("Session not found.");
    if (action !== "belong" && !(await can(access, action)).allowed) {
      notAllowed("Only this group's host and organizers can do that.");
    }
    return { session: await this.asShown(stored), access };
  }

  async asShown(
    session: SessionRecord,
    repository: Pick<DomainRepository, "listOpenPlaySyncGames"> = this.deps.repository,
  ): Promise<SessionRecord> {
    if (session.type !== "open_play" || session.status !== "active") return session;
    return viewOpenPlaySession(session, await repository.listOpenPlaySyncGames(session.id), this.deps.now());
  }

  /**
   * Rounds only; open play checks its own rules. Organizers may record scores, and members only
   * where the group lets them revise ended sessions.
   */
  async requireScoring(access: GroupAccess, session: SessionRecord): Promise<void> {
    const decision = session.status === "completed"
      ? await can(access, "revise_completed_session", { endedAt: session.endedAt, now: this.deps.now() })
      : await can(access, "organize");
    if (decision.allowed) return;
    notAllowed(decision.reason === "window_closed"
      ? SESSION_REVISION_WINDOW_CLOSED_ERROR
      : "Only this group's host and organizers can record scores.");
  }
}
