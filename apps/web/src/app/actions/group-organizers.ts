"use server";

import { can, getGroupAccess } from "@/app/actions/group-access";
import { domainRefusal, runAction } from "@/app/actions/action-result";
import { revalidatePath } from "next/cache";
import { getActionRepository, getGroupAdminService, requirePlayer } from "@/app/actions/action-context";
import {
  addGroupOrganizerSchema,
  addGroupPlayerSchema,
  removeGroupOrganizerSchema,
  removeGroupPlayerSchema,
  setPlayerPinnedSchema,
  transferGroupHostSchema,
  updateGroupOrganizersSchema,
} from "@/lib/validation/group";

// The rules live in lib/domain/group-admin-service.ts (#354), shared with /api/v1.

export async function addGroupPlayerByUsernameAction(input: unknown): Promise<{ ok: boolean; error?: string }> {
  return runAction(input, {
    schema: addGroupPlayerSchema,
    invalid: "Enter a valid username.",
    fallback: "Unable to look up that player.",
    hideErrorDetails: true,
  }, async (data) => {
    const repository = getActionRepository();
    const group = await repository.getGroup(data.groupId);
    if (!group) return { ok: false, error: "Group not found." };

    const access = await getGroupAccess(data.groupId, { group });
    if (!(await can(access, "organize")).allowed) {
      return { ok: false, error: "Only the host or a group organizer can add players." };
    }

    const account = await repository.getPlayerAccountByUsername(data.username.toLowerCase());
    if (!account) return { ok: false, error: "No player account uses that username." };
    const existing = (await repository.listPlayers(group.id)).find((player) => player.accountId === account.id);
    if (existing?.active) return { ok: false, error: "That player is already on the roster." };
    const player = await repository.addPlayerToGroup(account.id, group.id);
    if (!player) return { ok: false, error: "Unable to add that player to the roster." };
    revalidatePath(`/g/${group.id}`);
    revalidatePath("/players");
    revalidatePath("/players/groups");
    return { ok: true };
  });
}

export async function addGroupOrganizerAction(input: unknown): Promise<{ ok: boolean; error?: string }> {
  return runAction(input, {
    schema: addGroupOrganizerSchema,
    invalid: "Enter a valid player username.",
    fallback: "Unable to add this organizer.",
    hideErrorDetails: true,
    onError: domainRefusal,
  }, async (data) => {
    await getGroupAdminService().addOrganizer(await getGroupAccess(data.groupId, { accountId: await requirePlayer() }), data.playerId);
    revalidatePath(`/g/${data.groupId}`);
    revalidatePath("/players");
    return { ok: true };
  });
}

export async function removeGroupOrganizerAction(input: unknown): Promise<{ ok: boolean; error?: string }> {
  return runAction(input, {
    schema: removeGroupOrganizerSchema,
    invalid: "Invalid request.",
    fallback: "Unable to remove this organizer.",
    hideErrorDetails: true,
    onError: domainRefusal,
  }, async (data) => {
    await getGroupAdminService().removeOrganizer(await getGroupAccess(data.groupId, { accountId: await requirePlayer() }), data.playerId);
    revalidatePath(`/g/${data.groupId}`);
    revalidatePath("/players");
    return { ok: true };
  });
}

export async function updateGroupOrganizersAction(input: unknown): Promise<{ ok: boolean; error?: string }> {
  return runAction(input, {
    schema: updateGroupOrganizersSchema,
    invalid: "Invalid organizers update.",
    fallback: "Unable to update organizers.",
    hideErrorDetails: true,
    onError: domainRefusal,
  }, async (data) => {
    await getGroupAdminService().updateOrganizers(await getGroupAccess(data.groupId), data);
    revalidatePath(`/g/${data.groupId}`);
    revalidatePath("/players");
    return { ok: true };
  });
}

export async function removeGroupPlayerAction(input: unknown): Promise<{ ok: boolean; error?: string }> {
  return runAction(input, {
    schema: removeGroupPlayerSchema,
    invalid: "Invalid request.",
    fallback: "Unable to remove this player.",
    hideErrorDetails: true,
    onError: domainRefusal,
  }, async (data) => {
    await getGroupAdminService().removePlayer(await getGroupAccess(data.groupId), data.playerId);
    revalidatePath(`/g/${data.groupId}`);
    revalidatePath("/players");
    revalidatePath("/players/groups");
    return { ok: true };
  });
}

export async function transferGroupHostAction(input: unknown): Promise<{ ok: boolean; error?: string }> {
  return runAction(input, {
    schema: transferGroupHostSchema,
    invalid: { firstIssue: "Invalid request." },
    fallback: "Unable to transfer host privileges.",
    hideErrorDetails: true,
    onError: domainRefusal,
  }, async (data) => {
    await getGroupAdminService().transferHost(await getGroupAccess(data.groupId, { accountId: await requirePlayer() }), data.playerId, data.confirmationName);
    revalidatePath(`/g/${data.groupId}`);
    revalidatePath("/players");
    revalidatePath("/players/groups");
    return { ok: true };
  });
}

export async function setPlayerPinnedAction(input: unknown): Promise<{ ok: boolean; pinned?: boolean; error?: string }> {
  return runAction(input, {
    schema: setPlayerPinnedSchema,
    invalid: "Invalid pin request.",
    fallback: "Unable to update pinned player.",
    hideErrorDetails: true,
    onError: domainRefusal,
  }, async (data) => {
    await getGroupAdminService().setPinned(await getGroupAccess(data.groupId), data.playerId, data.pinned);
    revalidatePath(`/g/${data.groupId}`);
    revalidatePath(`/g/${data.groupId}/sessions/new`);
    return { ok: true, pinned: data.pinned };
  });
}
