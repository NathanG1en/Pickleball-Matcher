import { z } from "zod";

import { getActionRepository, getRosterService } from "@/app/actions/action-context";
import {
  ApiHttpError,
  apiOk,
  parseJsonBody,
  requireApiGroupAction,
  withApiV1,
} from "@/app/api/v1/_lib/http";

const patchPlayerSchema = z.object({
  pinned: z.boolean().optional(),
  name: z.string().trim().min(1).max(48).optional(),
  gender: z.enum(["male", "female"]).nullable().optional(),
  organizerAction: z.enum(["promote", "demote"]).optional(),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ groupId: string; playerId: string }> },
) {
  return withApiV1(async () => {
    const { groupId, playerId } = await context.params;
    const { access } = await requireApiGroupAction(request, groupId, "organize");
    const body = patchPlayerSchema.parse(await parseJsonBody(request));
    const repository = getActionRepository();
    const players = await repository.listPlayers(groupId, { includeInactive: true });
    const target = players.find((p) => p.id === playerId);
    if (!target) throw new ApiHttpError(404, "not_found", "Player not found.");

    if (body.pinned !== undefined || body.name !== undefined || body.gender !== undefined) {
      await repository.updatePlayer({
        id: playerId,
        groupId,
        ...(body.pinned !== undefined ? { pinned: body.pinned } : {}),
        ...(body.name !== undefined ? { name: body.name } : {}),
        ...(body.gender !== undefined ? { gender: body.gender } : {}),
      });
    }

    if (body.organizerAction) {
      const isHost = await access.isHost();
      if (!isHost) {
        throw new ApiHttpError(403, "not_allowed", "Only the host can change organizers.");
      }
      if (!target.accountId) {
        throw new ApiHttpError(400, "invalid", "Only registered accounts can be organizers.");
      }
      if (body.organizerAction === "promote") {
        await repository.addGroupOrganizer(groupId, target.accountId);
      } else {
        await repository.removeGroupOrganizer(groupId, target.accountId);
      }
    }

    return apiOk({ updated: true });
  });
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ groupId: string; playerId: string }> },
) {
  return withApiV1(async () => {
    const { groupId, playerId } = await context.params;
    await requireApiGroupAction(request, groupId, "organize");
    await getRosterService().deletePlayer(groupId, playerId);
    return apiOk({ deleted: true });
  });
}
