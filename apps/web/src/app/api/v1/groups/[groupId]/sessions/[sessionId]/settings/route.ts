import { z } from "zod";

import { getSessionAdminService } from "@/app/actions/action-context";
import { apiOk, getOpenPlayService, parseJsonBody, requireApiGroupAction, withApiV1 } from "@/app/api/v1/_lib/http";
import { updateSessionNameSchema } from "@/lib/validation/session";

type Context = { params: Promise<{ groupId: string; sessionId: string }> };

const bodySchema = z
  .object({
    name: updateSessionNameSchema.shape.name.optional(),
    /** Open play only: the day it was played. */
    startedAt: z.string().datetime({ offset: true }).optional(),
  })
  .strict();

export async function PATCH(request: Request, context: Context) {
  return withApiV1(async () => {
    const { groupId, sessionId } = await context.params;
    const { access } = await requireApiGroupAction(request, groupId, "organize");
    const { name, startedAt } = bodySchema.parse(await parseJsonBody(request));
    if (name !== undefined) await getSessionAdminService().rename(groupId, sessionId, name);
    if (startedAt !== undefined) await getOpenPlayService().changeDate(access, { groupId, sessionId, startedAt });
    return apiOk({ updated: true as const });
  });
}

export async function DELETE(request: Request, context: Context) {
  return withApiV1(async () => {
    const { groupId, sessionId } = await context.params;
    await requireApiGroupAction(request, groupId, "organize");
    await getSessionAdminService().delete(groupId, sessionId);
    return apiOk({ deleted: true as const });
  });
}
