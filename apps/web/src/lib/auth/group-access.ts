import { isWithinRevisionWindow, parseGroupOrganizerPermissions } from "@/lib/auth/group-permissions";
import type { GroupRepository } from "@/lib/domain/repositories";
import type {
  GroupOrganizerPermissionKey,
  GroupOrganizerPermissions,
  GroupRecord,
  PlayerRecord,
} from "@/lib/domain/types";

/**
 * Who is asking (#226). An account, a guest on this device, both or neither. The guest is
 * read only when a rule needs it.
 */
export interface Actor {
  readonly accountId: string | null;
  readonly guestPlayerId: () => Promise<string | null>;
}

export function actorOf(accountId: string | null, guestPlayerId: string | null = null): Actor {
  return { accountId, guestPlayerId: async () => guestPlayerId };
}

type GroupAccessRepository = Pick<GroupRepository, "getGroup" | "isGroupOrganizer" | "listPlayers">;

/**
 * What an actor is to one group. Each fact is loaded the first time a rule asks for it and
 * then reused, so a check costs the same queries as the hand-written check it replaced.
 * Pass `group` or `roster` when the caller has already loaded them; a roster must include
 * at least every active player.
 */
export class GroupAccess {
  private groupLoad?: Promise<GroupRecord | null>;
  private organizerLoad?: Promise<boolean>;
  private rosterLoad?: Promise<readonly PlayerRecord[]>;
  private guestLoad?: Promise<string | null>;

  constructor(
    private readonly repository: GroupAccessRepository,
    readonly groupId: string,
    readonly actor: Actor,
    loaded: { group?: GroupRecord | null; roster?: readonly PlayerRecord[] } = {},
  ) {
    if (loaded.group !== undefined) this.groupLoad = Promise.resolve(loaded.group);
    if (loaded.roster) this.rosterLoad = Promise.resolve(loaded.roster);
  }

  get accountId(): string | null {
    return this.actor.accountId;
  }

  group(): Promise<GroupRecord | null> {
    return (this.groupLoad ??= this.repository.getGroup(this.groupId));
  }

  /** The host, or an organizer the host appointed. */
  isOrganizer(): Promise<boolean> {
    const { accountId } = this;
    return (this.organizerLoad ??= accountId
      ? this.repository.isGroupOrganizer(this.groupId, accountId)
      : Promise.resolve(false));
  }

  async isHost(): Promise<boolean> {
    const group = await this.group();
    return Boolean(this.accountId && group?.ownerAccountId === this.accountId);
  }

  async permissions(): Promise<GroupOrganizerPermissions> {
    return parseGroupOrganizerPermissions((await this.group())?.organizerPermissions);
  }

  roster(): Promise<readonly PlayerRecord[]> {
    return (this.rosterLoad ??= this.repository.listPlayers(this.groupId, { includeInactive: true }));
  }

  guestPlayerId(): Promise<string | null> {
    return (this.guestLoad ??= this.actor.guestPlayerId());
  }

  /** The signed-in account's active roster player. */
  async accountPlayer(): Promise<PlayerRecord | null> {
    const { accountId } = this;
    if (!accountId) return null;
    return (await this.roster()).find((p) => p.accountId === accountId && p.active) ?? null;
  }

  /** The active roster player this device joined as a guest. */
  async guestPlayer(): Promise<PlayerRecord | null> {
    const guestId = await this.guestPlayerId();
    if (!guestId) return null;
    return (await this.roster()).find((p) => p.id === guestId && p.active) ?? null;
  }

  /** The player acting: the account's player when signed in, otherwise the guest's. */
  async actingPlayer(): Promise<PlayerRecord | null> {
    return this.accountId ? this.accountPlayer() : this.guestPlayer();
  }

  /** On the active roster, as an account or as this device's guest. */
  async isMember(): Promise<boolean> {
    return Boolean((await this.accountPlayer()) ?? (await this.guestPlayer()));
  }
}

/**
 * Everything a group lets someone do (#226).
 * - `organize`: run sessions and manage the roster (host or organizer).
 * - `host`: host-only actions.
 * - `belong`: see what members see (organizer, or an account on the active roster).
 * - `view_session`: watch a session (organizer, or an active member or guest).
 * - `view_tournament`: anyone in a public group; otherwise whoever may watch its sessions.
 * - `start_open_play`, `revise_completed_session`: organizers, and account members when the
 *   group turns the member permission on (revisions also within the revision window).
 * - an organizer permission key: the host, and organizers the group grants it to.
 */
export type GroupAction =
  | "organize"
  | "host"
  | "belong"
  | "view_session"
  | "view_tournament"
  | "start_open_play"
  | "revise_completed_session"
  | OrganizerPermission;

/** The permissions a host can grant organizers (the members_* ones go through their own actions). */
export type OrganizerPermission = Exclude<GroupOrganizerPermissionKey, "members_start_open_play" | "members_revise_session">;

export type GroupDecision =
  | { readonly allowed: true; readonly reason: null }
  | { readonly allowed: false; readonly reason: "forbidden" | "window_closed" };

const ALLOW: GroupDecision = { allowed: true, reason: null };
const DENY: GroupDecision = { allowed: false, reason: "forbidden" };
const decide = (allowed: boolean): GroupDecision => (allowed ? ALLOW : DENY);

/**
 * The one place a group's rules live. Each branch asks for facts in the order the checks
 * it replaced did, so unneeded queries are still skipped.
 */
export async function can(
  access: GroupAccess,
  action: GroupAction,
  context: { readonly endedAt?: Date | null; readonly now?: Date } = {},
): Promise<GroupDecision> {
  switch (action) {
    case "organize":
      return decide(await access.isOrganizer());

    case "host":
      return decide(await access.isHost());

    case "belong":
      if (await access.isOrganizer()) return ALLOW;
      return decide(Boolean(await access.accountPlayer()));

    case "view_session": {
      if (!access.accountId && !(await access.guestPlayerId())) return DENY;
      if (await access.isMember()) return ALLOW;
      return decide(await access.isOrganizer());
    }

    case "view_tournament":
      if ((await access.group())?.isPublic) return ALLOW;
      return can(access, "view_session");

    case "start_open_play":
    case "revise_completed_session": {
      if (await access.isOrganizer()) return ALLOW;
      if (!access.accountId) return DENY;
      if (!(await access.group())) return DENY;
      if (await access.isHost()) return ALLOW;
      const permissions = await access.permissions();
      const memberKey = action === "start_open_play" ? "members_start_open_play" : "members_revise_session";
      if (!permissions[memberKey]) return DENY;
      if (!(await access.accountPlayer())) return DENY;
      if (
        action === "revise_completed_session" &&
        !isWithinRevisionWindow(context.endedAt, permissions.members_revise_session_window_hours, context.now ?? new Date())
      ) {
        return { allowed: false, reason: "window_closed" };
      }
      return ALLOW;
    }

    default: {
      if (await access.isHost()) return ALLOW;
      if (!(await access.isOrganizer())) return DENY;
      return decide((await access.permissions())[action]);
    }
  }
}
