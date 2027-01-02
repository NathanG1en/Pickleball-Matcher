import { z } from "zod";

import { getGroupAdminService, getRosterService } from "@/app/actions/action-context";
import {
  ApiHttpError,
  apiOk,
  parseJsonBody,
  requireApiGroupAction,
  requireApiGroupPlayer,
  withApiV1,
} from "@/app/api/v1/_lib/http";
import { updatePlayerSchema } from "@/lib/validation/group";

type Context = { params: Promise<{ groupId: string; playerId: string }> };

const actionSchema = z.object({
  pinned: z.boolean().optional(),
  organizerAction: z.enum(["promote", "demote"]).optional(),
});

/** Pins a player, changes whether they organize, or edits a guest's name, gender and starting rating. */
export async function PATCH(request: Request, context: Context) {
  return withApiV1(async () => {
    const { groupId, playerId } = await context.params;
    const { access } = await requireApiGroupAction(request, groupId, "organize");
    const raw = await parseJsonBody(request);
    if (!raw || typeof raw !== "object") throw new ApiHttpError(422, "invalid", "Invalid player update data");
    const { pinned, organizerAction, ...edits } = raw as Record<string, unknown>;
    const actions = actionSchema.parse({ pinned, organizerAction });

    if (Object.keys(edits).length > 0) {
      const update = updatePlayerSchema.parse({ ...edits, groupId, playerId, idempotencyKey: "api" });
      await getRosterService().updatePlayer(update);
    }
    const admin = getGroupAdminService();
    if (actions.pinned !== undefined) await admin.setPinned(access, playerId, actions.pinned);
    if (actions.organizerAction === "promote") await admin.addOrganizer(access, playerId);
    if (actions.organizerAction === "demote") await admin.removeOrganizer(access, playerId);
    return apiOk({ updated: true as const });
  });
}

export async function DELETE(request: Request, context: Context) {
  return withApiV1(async () => {
    const { groupId, playerId } = await context.params;
    const { access } = await requireApiGroupPlayer(request, groupId);
    await getGroupAdminService().removePlayer(access, playerId);
    return apiOk({ deleted: true as const });
  });
}
