"use server";

import { revalidatePath } from "next/cache";
import {
  getActionRepository,
  getActiveOrganizerSession,
  getActivePlayerAccountId,
  requireGroupPermission,
  requireOrganizer,
  requirePlayer,
} from "@/app/actions/action-context";
import {
  addGroupOrganizerSchema,
  addGroupPlayerSchema,
  removeGroupOrganizerSchema,
  removeGroupPlayerSchema,
  setPlayerPinnedSchema,
  transferGroupHostSchema,
  updateGroupOrganizersSchema,
} from "@/lib/validation/group";

export async function addGroupPlayerByUsernameAction(input: unknown): Promise<{ ok: boolean; error?: string }> {
  const parsed = addGroupPlayerSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Enter a valid username." };
  try {
    const repository = getActionRepository();
    const group = await repository.getGroup(parsed.data.groupId);
    if (!group) return { ok: false, error: "Group not found." };

    const accountId = await getActivePlayerAccountId();
    const isHost = Boolean(accountId && group.ownerAccountId === accountId);
    const isAccountOrganizer = Boolean(accountId && (await repository.isGroupOrganizer(parsed.data.groupId, accountId)));
    const organizerSession = await getActiveOrganizerSession();
    const isSessionOrganizer = Boolean(organizerSession && organizerSession.groupId === parsed.data.groupId);

    if (!isHost && !isAccountOrganizer && !isSessionOrganizer) {
      return { ok: false, error: "Only the host or a group organizer can add players." };
    }

    const account = await repository.getPlayerAccountByUsername(parsed.data.username.toLowerCase());
    if (!account) return { ok: false, error: "No player account uses that username." };
    const existing = (await repository.listPlayers(group.id)).find((player) => player.accountId === account.id);
    if (existing?.active) return { ok: false, error: "That player is already on the roster." };
    const player = await repository.addPlayerToGroup(account.id, group.id);
    if (!player) return { ok: false, error: "Unable to add that player to the roster." };
    revalidatePath(`/g/${group.id}`);
    revalidatePath(`/g/${group.id}/players`);
    revalidatePath("/players");
    revalidatePath("/players/groups");
    return { ok: true };
  } catch {
    return { ok: false, error: "Unable to look up that player." };
  }
}

export async function addGroupOrganizerAction(input: unknown): Promise<{ ok: boolean; error?: string }> {
  const parsed = addGroupOrganizerSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Enter a valid player username." };
  try {
    const { group } = await requireGroupPermission(parsed.data.groupId, "manage_organizers");
    const repository = getActionRepository();
    const player = (await repository.listPlayers(group.id)).find(({ id }) => id === parsed.data.playerId);
    if (!player?.accountId) return { ok: false, error: "This player must have an account to become an organizer." };
    if (player.accountId === group.ownerAccountId) return { ok: false, error: "You are already the host." };
    await repository.addGroupOrganizer(group.id, player.accountId);
    revalidatePath(`/g/${group.id}`);
    revalidatePath("/players");
    return { ok: true };
  } catch (error: unknown) {
    if (error instanceof Error && error.name === "AuthorizationError") {
      return { ok: false, error: "Only the host can add organizers." };
    }
    return { ok: false, error: "Unable to add this organizer." };
  }
}

export async function removeGroupOrganizerAction(input: unknown): Promise<{ ok: boolean; error?: string }> {
  const parsed = removeGroupOrganizerSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Invalid request." };
  try {
    const { group } = await requireGroupPermission(parsed.data.groupId, "manage_organizers");
    const repository = getActionRepository();
    const player = (await repository.listPlayers(group.id)).find(({ id }) => id === parsed.data.playerId);
    if (!player?.accountId) return { ok: false, error: "This player does not have an organizer account." };
    if (player.accountId === group.ownerAccountId) return { ok: false, error: "The host cannot be removed as an organizer." };
    await repository.removeGroupOrganizer(group.id, player.accountId);
    revalidatePath(`/g/${group.id}`);
    revalidatePath("/players");
    return { ok: true };
  } catch (error: unknown) {
    if (error instanceof Error && error.name === "AuthorizationError") {
      return { ok: false, error: "Only the host can remove organizers." };
    }
    return { ok: false, error: "Unable to remove this organizer." };
  }
}

export async function updateGroupOrganizersAction(input: unknown): Promise<{ ok: boolean; error?: string }> {
  const parsed = updateGroupOrganizersSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Invalid organizers update." };
  try {
    const { group } = await requireGroupPermission(parsed.data.groupId, "manage_organizers");
    const repository = getActionRepository();

    if (group.ownerAccountId && parsed.data.removeAccountIds.includes(group.ownerAccountId)) {
      return { ok: false, error: "The host cannot be removed as an organizer." };
    }

    for (const accountId of parsed.data.removeAccountIds) {
      if (accountId !== group.ownerAccountId) {
        await repository.removeGroupOrganizer(group.id, accountId);
      }
    }

    for (const accountId of parsed.data.addAccountIds) {
      if (accountId !== group.ownerAccountId) {
        await repository.addGroupOrganizer(group.id, accountId);
      }
    }

    revalidatePath(`/g/${group.id}`);
    revalidatePath("/players");
    return { ok: true };
  } catch (error: unknown) {
    if (error instanceof Error && error.name === "AuthorizationError") {
      return { ok: false, error: "You do not have permission to manage organizers." };
    }
    return { ok: false, error: "Unable to update organizers." };
  }
}

export async function removeGroupPlayerAction(input: unknown): Promise<{ ok: boolean; error?: string }> {
  const parsed = removeGroupPlayerSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Invalid request." };
  try {
    const repository = getActionRepository();
    const group = await repository.getGroup(parsed.data.groupId);
    if (!group) return { ok: false, error: "Group not found." };

    const accountId = await getActivePlayerAccountId();
    const isHost = Boolean(accountId && group.ownerAccountId === accountId);
    const isAccountOrganizer = Boolean(accountId && (await repository.isGroupOrganizer(parsed.data.groupId, accountId)));
    const organizerSession = await getActiveOrganizerSession();
    const isSessionOrganizer = Boolean(organizerSession && organizerSession.groupId === parsed.data.groupId);

    if (!isHost && !isAccountOrganizer && !isSessionOrganizer) {
      return { ok: false, error: "Only the host or a group organizer can remove players." };
    }

    const player = (await repository.listPlayers(parsed.data.groupId, { includeInactive: true })).find(
      ({ id }) => id === parsed.data.playerId,
    );
    if (!player) return { ok: false, error: "Player not found." };

    if (player.accountId && player.accountId === group.ownerAccountId) {
      return { ok: false, error: "The host cannot be removed from the group." };
    }

    if (!isHost) {
      const isTargetOrganizer = Boolean(
        player.accountId && (await repository.isGroupOrganizer(parsed.data.groupId, player.accountId)),
      );
      if (isTargetOrganizer) {
        return { ok: false, error: "Only the host can remove organizers." };
      }
    }

    const removed = await repository.removePlayerFromGroup(parsed.data.playerId, parsed.data.groupId);
    if (!removed) return { ok: false, error: "Unable to remove this player." };

    revalidatePath(`/g/${group.id}`);
    revalidatePath(`/g/${group.id}/players`);
    revalidatePath("/players");
    revalidatePath("/players/groups");
    return { ok: true };
  } catch {
    return { ok: false, error: "Unable to remove this player." };
  }
}

export async function transferGroupHostAction(input: unknown): Promise<{ ok: boolean; error?: string }> {
  const parsed = transferGroupHostSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid request." };
  try {
    const accountId = await requirePlayer();
    const repository = getActionRepository();
    const group = await repository.getGroup(parsed.data.groupId);
    if (!group) return { ok: false, error: "Group not found." };
    if (group.ownerAccountId !== accountId) {
      return { ok: false, error: "Only the host can transfer host privileges." };
    }
    if (group.name.trim() !== parsed.data.confirmationName.trim()) {
      return { ok: false, error: "Group name does not match." };
    }
    const player = (await repository.listPlayers(group.id)).find(({ id }) => id === parsed.data.playerId);
    if (!player) return { ok: false, error: "Player not found." };
    if (!player.accountId) {
      return { ok: false, error: "This player must have an account to become the host." };
    }
    if (player.accountId === accountId) {
      return { ok: false, error: "You are already the host." };
    }
    const isTargetOrganizer = await repository.isGroupOrganizer(group.id, player.accountId);
    if (!isTargetOrganizer) {
      return { ok: false, error: "The new host must already be a group organizer." };
    }

    await repository.transferGroupHost(group.id, player.accountId);
    revalidatePath(`/g/${group.id}`);
    revalidatePath(`/g/${group.id}/players`);
    revalidatePath("/players");
    revalidatePath("/players/groups");
    return { ok: true };
  } catch {
    return { ok: false, error: "Unable to transfer host privileges." };
  }
}

export async function setPlayerPinnedAction(
  input: unknown,
): Promise<{ ok: boolean; pinned?: boolean; error?: string }> {
  const parsed = setPlayerPinnedSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Invalid pin request." };
  try {
    await requireOrganizer(parsed.data.groupId);
    const repository = getActionRepository();
    const players = await repository.listPlayers(parsed.data.groupId, { includeInactive: true });
    const target = players.find((p) => p.id === parsed.data.playerId);
    if (!target) return { ok: false, error: "Player not found." };

    await repository.updatePlayer({
      id: parsed.data.playerId,
      groupId: parsed.data.groupId,
      pinned: parsed.data.pinned,
    });

    revalidatePath(`/g/${parsed.data.groupId}`);
    revalidatePath(`/g/${parsed.data.groupId}/players`);
    revalidatePath(`/g/${parsed.data.groupId}/sessions/new`);
    return { ok: true, pinned: parsed.data.pinned };
  } catch {
    return { ok: false, error: "Unable to update pinned player." };
  }
}

