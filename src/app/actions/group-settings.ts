"use server";

import { runAction } from "@/app/actions/action-result";
import { revalidatePath } from "next/cache";
import {
  getActionRepository,
  requireGroupPermission,
  requireGroupHost,
} from "@/app/actions/action-context";
import {
  GROUP_ORGANIZER_PERMISSION_DEFINITIONS,
  parseGroupOrganizerPermissions,
} from "@/lib/auth/group-permissions";
import {
  deleteGroupSchema,
  updateGroupNameSchema,
  updateGroupPermissionsSchema,
  updateGroupVisibilitySchema,
} from "@/lib/validation/group";

export async function updateGroupVisibilityAction(input: unknown): Promise<{ ok: boolean; error?: string }> {
  return runAction(input, {
    schema: updateGroupVisibilitySchema,
    invalid: "Choose a valid group visibility setting.",
    fallback: "Unable to update group visibility.",
    unauthorized: "You do not have permission to edit group privacy.",
    hideErrorDetails: true,
  }, async (data) => {
    await requireGroupPermission(data.groupId, "edit_group_privacy");
    await getActionRepository().updateGroupVisibility(data.groupId, data.isPublic);
    revalidatePath(`/g/${data.groupId}`);
    revalidatePath("/players/groups");
    return { ok: true };
  });
}

export async function updateGroupNameAction(input: unknown): Promise<{ ok: boolean; error?: string }> {
  return runAction(input, {
    schema: updateGroupNameSchema,
    invalid: { firstIssue: "Enter a valid group name." },
    fallback: "Unable to update group name.",
    unauthorized: "You do not have permission to edit the group name.",
    hideErrorDetails: true,
  }, async (data) => {
    const { group } = await requireGroupPermission(data.groupId, "edit_group_name");
    const repository = getActionRepository();
    const trimmed = data.name.trim();
    if (trimmed === group.name.trim()) return { ok: true };

    const existing = await repository.getGroupsByName(trimmed);
    if (existing.some((g) => g.id !== group.id)) {
      return { ok: false, error: "A group with this exact name already exists." };
    }

    await repository.updateGroupName(group.id, trimmed);
    revalidatePath(`/g/${group.id}`);
    revalidatePath("/players");
    revalidatePath("/players/groups");
    return { ok: true };
  });
}

export async function updateGroupPermissionsAction(input: unknown): Promise<{ ok: boolean; error?: string }> {
  return runAction(input, {
    schema: updateGroupPermissionsSchema,
    invalid: "Invalid permissions data.",
    fallback: "Unable to update organizer permissions.",
    unauthorized: "Only the host can configure organizer permissions.",
    hideErrorDetails: true,
  }, async (data) => {
    let isHost = false;
    try {
      await requireGroupHost(data.groupId);
      isHost = true;
    } catch (hostError: unknown) {
      if (!(hostError instanceof Error) || hostError.name !== "AuthorizationError") {
        throw hostError;
      }
    }

    if (isHost) {
      await getActionRepository().updateGroupOrganizerPermissions(
        data.groupId,
        data.permissions,
      );
      revalidatePath(`/g/${data.groupId}`);
      return { ok: true };
    }

    const { group } = await requireGroupPermission(data.groupId, "manage_member_permissions");
    const currentPerms = parseGroupOrganizerPermissions(group.organizerPermissions);
    const organizerKeyChanged = GROUP_ORGANIZER_PERMISSION_DEFINITIONS.some(
      (def) => data.permissions[def.key] !== currentPerms[def.key],
    );
    if (organizerKeyChanged) {
      return { ok: false, error: "Only the host can configure organizer permissions." };
    }

    await getActionRepository().updateGroupOrganizerPermissions(data.groupId, {
      ...currentPerms,
      members_revise_session: data.permissions.members_revise_session,
      members_revise_session_window_hours: data.permissions.members_revise_session_window_hours,
      members_start_open_play: data.permissions.members_start_open_play,
    });
    revalidatePath(`/g/${data.groupId}`);
    return { ok: true };
  });
}

export async function deleteGroupAction(input: unknown): Promise<{ ok: boolean; error?: string }> {
  return runAction(input, {
    schema: deleteGroupSchema,
    invalid: { firstIssue: "Enter the group name to confirm." },
    fallback: "Unable to delete group.",
    unauthorized: "You do not have permission to delete this group.",
    hideErrorDetails: true,
  }, async (data) => {
    const { group } = await requireGroupPermission(data.groupId, "delete_group");
    const repository = getActionRepository();
    if (group.name.trim() !== data.confirmationName.trim()) {
      return { ok: false, error: "Group name does not match." };
    }

    await repository.deleteGroup(group.id);
    revalidatePath("/players");
    revalidatePath("/players/groups");
    revalidatePath("/");
    return { ok: true };
  });
}
