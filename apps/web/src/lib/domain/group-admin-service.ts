import { can, type GroupAccess, type OrganizerPermission } from "@/lib/auth/group-access";
import { GROUP_ORGANIZER_PERMISSION_DEFINITIONS, parseGroupOrganizerPermissions } from "@/lib/auth/group-permissions";
import { invalid, notAllowed, notFound } from "@/lib/domain/errors";
import type { GroupRepository, Transactional } from "@/lib/domain/repositories";
import type { GroupOrganizerPermissions, GroupRecord, PlayerRecord } from "@/lib/domain/types";

/**
 * Running a group (#354): its name, privacy and permissions, who organizes it, who hosts it,
 * and removing or pinning players. The server actions in app/actions/group-settings.ts and
 * group-organizers.ts and the mobile routes under /api/v1/groups both call it, so the two apps
 * follow the same rules. Every method checks the caller's access itself.
 *
 * Refusals throw DomainError (#289) with the messages the actions have always shown.
 */

export type GroupAdminRepository = Transactional<
  Pick<
    GroupRepository,
    | "getGroup"
    | "listPlayers"
    | "updatePlayer"
    | "isGroupOrganizer"
    | "addGroupOrganizer"
    | "removeGroupOrganizer"
    | "transferGroupHost"
    | "removePlayerFromGroup"
    | "updateGroupName"
    | "updateGroupVisibility"
    | "updateGroupOrganizerPermissions"
    | "deleteGroup"
  >
>;

const HOST_IS_ORGANIZER = "The host cannot be removed as an organizer.";

export class GroupAdminService {
  constructor(private readonly repository: GroupAdminRepository) {}

  private async group(access: GroupAccess): Promise<GroupRecord> {
    return (await access.group()) ?? notFound("Group not found.");
  }

  private async permitted(access: GroupAccess, action: OrganizerPermission | "organize" | "host", refused: string): Promise<GroupRecord> {
    const group = await this.group(access);
    if (!(await can(access, action)).allowed) notAllowed(refused);
    return group;
  }

  private async rosterPlayer(groupId: string, playerId: string, includeInactive = false): Promise<PlayerRecord | undefined> {
    return (await this.repository.listPlayers(groupId, { includeInactive })).find(({ id }) => id === playerId);
  }

  async rename(access: GroupAccess, name: string): Promise<void> {
    const group = await this.permitted(access, "edit_group_name", "You do not have permission to edit the group name.");
    const trimmed = name.trim();
    if (trimmed !== group.name.trim()) await this.repository.updateGroupName(group.id, trimmed);
  }

  async setVisibility(access: GroupAccess, isPublic: boolean): Promise<void> {
    const group = await this.permitted(access, "edit_group_privacy", "You do not have permission to edit group privacy.");
    await this.repository.updateGroupVisibility(group.id, isPublic);
  }

  /** The host sets every permission; an organizer the host trusts with it sets only the member ones. */
  async updatePermissions(access: GroupAccess, permissions: GroupOrganizerPermissions): Promise<void> {
    const hostOnly = "Only the host can configure organizer permissions.";
    const group = await this.group(access);
    if ((await can(access, "host")).allowed) {
      await this.repository.updateGroupOrganizerPermissions(group.id, permissions);
      return;
    }
    if (!(await can(access, "manage_member_permissions")).allowed) notAllowed(hostOnly);
    const current = parseGroupOrganizerPermissions(group.organizerPermissions);
    if (GROUP_ORGANIZER_PERMISSION_DEFINITIONS.some(({ key }) => permissions[key] !== current[key])) notAllowed(hostOnly);
    await this.repository.updateGroupOrganizerPermissions(group.id, {
      ...current,
      members_revise_session: permissions.members_revise_session,
      members_revise_session_window_hours: permissions.members_revise_session_window_hours,
      members_start_open_play: permissions.members_start_open_play,
    });
  }

  async deleteGroup(access: GroupAccess, confirmationName: string): Promise<void> {
    const group = await this.permitted(access, "delete_group", "You do not have permission to delete this group.");
    if (group.name.trim() !== confirmationName.trim()) invalid("Group name does not match.");
    await this.repository.deleteGroup(group.id);
  }

  async addOrganizer(access: GroupAccess, playerId: string): Promise<void> {
    const group = await this.permitted(access, "manage_organizers", "Only the host can add organizers.");
    const player = await this.rosterPlayer(group.id, playerId);
    if (!player?.accountId) invalid("This player must have an account to become an organizer.");
    if (player.accountId === group.ownerAccountId) invalid("You are already the host.");
    await this.repository.addGroupOrganizer(group.id, player.accountId);
  }

  async removeOrganizer(access: GroupAccess, playerId: string): Promise<void> {
    const group = await this.permitted(access, "manage_organizers", "Only the host can remove organizers.");
    const player = await this.rosterPlayer(group.id, playerId);
    if (!player?.accountId) invalid("This player does not have an organizer account.");
    if (player.accountId === group.ownerAccountId) invalid(HOST_IS_ORGANIZER);
    await this.repository.removeGroupOrganizer(group.id, player.accountId);
  }

  /** Applies the whole change or none of it (#225). */
  async updateOrganizers(
    access: GroupAccess,
    change: { readonly addAccountIds: readonly string[]; readonly removeAccountIds: readonly string[] },
  ): Promise<void> {
    const group = await this.permitted(access, "manage_organizers", "You do not have permission to manage organizers.");
    if (group.ownerAccountId && change.removeAccountIds.includes(group.ownerAccountId)) invalid(HOST_IS_ORGANIZER);
    await this.repository.transaction(async (transaction) => {
      for (const accountId of change.removeAccountIds) await transaction.removeGroupOrganizer(group.id, accountId);
      for (const accountId of change.addAccountIds) {
        if (accountId !== group.ownerAccountId) await transaction.addGroupOrganizer(group.id, accountId);
      }
    });
  }

  /** Organizers remove players, the host alone removes organizers, and nobody removes the host. */
  async removePlayer(access: GroupAccess, playerId: string): Promise<void> {
    const group = await this.permitted(access, "organize", "Only the host or a group organizer can remove players.");
    const player = (await this.rosterPlayer(group.id, playerId, true)) ?? notFound("Player not found.");
    if (player.accountId && player.accountId === group.ownerAccountId) invalid("The host cannot be removed from the group.");
    if (!(await access.isHost()) && player.accountId && (await this.repository.isGroupOrganizer(group.id, player.accountId))) {
      notAllowed("Only the host can remove organizers.");
    }
    if (!(await this.repository.removePlayerFromGroup(playerId, group.id))) invalid("Unable to remove this player.");
  }

  /** Hands the group to one of its organizers, confirmed by typing its name. */
  async transferHost(access: GroupAccess, playerId: string, confirmationName: string): Promise<void> {
    const group = await this.permitted(access, "host", "Only the host can transfer host privileges.");
    if (group.name.trim() !== confirmationName.trim()) invalid("Group name does not match.");
    const player = (await this.rosterPlayer(group.id, playerId)) ?? notFound("Player not found.");
    if (!player.accountId) invalid("This player must have an account to become the host.");
    if (player.accountId === access.accountId) invalid("You are already the host.");
    if (!(await this.repository.isGroupOrganizer(group.id, player.accountId))) {
      invalid("The new host must already be a group organizer.");
    }
    await this.repository.transferGroupHost(group.id, player.accountId);
  }

  async setPinned(access: GroupAccess, playerId: string, pinned: boolean): Promise<void> {
    const group = await this.permitted(access, "organize", "Only the host or a group organizer can pin players.");
    if (!(await this.rosterPlayer(group.id, playerId, true))) notFound("Player not found.");
    await this.repository.updatePlayer({ id: playerId, groupId: group.id, pinned });
  }
}
