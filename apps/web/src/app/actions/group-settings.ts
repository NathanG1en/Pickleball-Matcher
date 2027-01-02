"use server";

import { domainRefusal, runAction } from "@/app/actions/action-result";
import { revalidatePath } from "next/cache";
import { getGroupAdminService } from "@/app/actions/action-context";
import { getGroupAccess } from "@/app/actions/group-access";
import {
  deleteGroupSchema,
  updateGroupNameSchema,
  updateGroupPermissionsSchema,
  updateGroupVisibilitySchema,
} from "@/lib/validation/group";

// The rules live in lib/domain/group-admin-service.ts (#354), shared with /api/v1.

export async function updateGroupVisibilityAction(input: unknown): Promise<{ ok: boolean; error?: string }> {
  return runAction(input, {
    schema: updateGroupVisibilitySchema,
    invalid: "Choose a valid group visibility setting.",
    fallback: "Unable to update group visibility.",
    hideErrorDetails: true,
    onError: domainRefusal,
  }, async (data) => {
    await getGroupAdminService().setVisibility(await getGroupAccess(data.groupId), data.isPublic);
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
    hideErrorDetails: true,
    onError: domainRefusal,
  }, async (data) => {
    await getGroupAdminService().rename(await getGroupAccess(data.groupId), data.name);
    revalidatePath(`/g/${data.groupId}`);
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
    hideErrorDetails: true,
    onError: domainRefusal,
  }, async (data) => {
    await getGroupAdminService().updatePermissions(await getGroupAccess(data.groupId), data.permissions);
    revalidatePath(`/g/${data.groupId}`);
    return { ok: true };
  });
}

export async function deleteGroupAction(input: unknown): Promise<{ ok: boolean; error?: string }> {
  return runAction(input, {
    schema: deleteGroupSchema,
    invalid: { firstIssue: "Enter the group name to confirm." },
    fallback: "Unable to delete group.",
    hideErrorDetails: true,
    onError: domainRefusal,
  }, async (data) => {
    await getGroupAdminService().deleteGroup(await getGroupAccess(data.groupId), data.confirmationName);
    revalidatePath("/players");
    revalidatePath("/players/groups");
    revalidatePath("/");
    return { ok: true };
  });
}
