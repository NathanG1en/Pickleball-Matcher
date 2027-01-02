import { z } from "zod";

import { getGroupAdminService } from "@/app/actions/action-context";
import {
  ApiHttpError,
  apiOk,
  getApiGroupAccess,
  parseJsonBody,
  requireApiGroupPlayer,
  withApiV1,
} from "@/app/api/v1/_lib/http";
import { can } from "@/lib/auth/group-access";
import { groupOrganizerPermissionsSchema, updateGroupNameSchema } from "@/lib/validation/group";
import { loadMobileDashboard } from "./_dashboard";

type Context = { params: Promise<{ groupId: string }> };

const updateGroupSchema = z
  .object({
    name: updateGroupNameSchema.shape.name.optional(),
    isPublic: z.boolean().optional(),
    permissions: groupOrganizerPermissionsSchema.optional(),
  })
  .strict();

const deleteGroupSchema = z.object({ confirmationName: z.string().trim().min(1, "Enter the group name to confirm.") });

/** The group screen. Anyone may open a public group, signed in or not; a private one is for its members. */
export async function GET(request: Request, context: Context) {
  return withApiV1(async () => {
    const { groupId } = await context.params;
    const access = await getApiGroupAccess(request, groupId);
    const group = await access.group();
    if (!group) throw new ApiHttpError(404, "not_found", "Group not found.");
    if (!group.isPublic && !(await can(access, "view_session")).allowed) {
      throw access.accountId
        ? new ApiHttpError(403, "not_allowed", "This group is private.")
        : new ApiHttpError(401, "unauthorized", "Sign in required.");
    }
    return apiOk(await loadMobileDashboard(access, group));
  });
}

export async function PATCH(request: Request, context: Context) {
  return withApiV1(async () => {
    const { groupId } = await context.params;
    const { access } = await requireApiGroupPlayer(request, groupId);
    const body = updateGroupSchema.parse(await parseJsonBody(request));
    const service = getGroupAdminService();
    if (body.name !== undefined) await service.rename(access, body.name);
    if (body.isPublic !== undefined) await service.setVisibility(access, body.isPublic);
    if (body.permissions) await service.updatePermissions(access, body.permissions);
    return apiOk({ updated: true as const });
  });
}

export async function DELETE(request: Request, context: Context) {
  return withApiV1(async () => {
    const { groupId } = await context.params;
    const { access } = await requireApiGroupPlayer(request, groupId);
    const { confirmationName } = deleteGroupSchema.parse(await parseJsonBody(request));
    await getGroupAdminService().deleteGroup(access, confirmationName);
    return apiOk({ deleted: true as const });
  });
}
