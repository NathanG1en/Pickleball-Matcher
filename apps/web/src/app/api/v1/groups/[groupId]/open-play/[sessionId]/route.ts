import { z } from "zod";

import {
  apiOk,
  getApiGroupAccess,
  getOpenPlayService,
  parseJsonBody,
  withApiV1,
} from "@/app/api/v1/_lib/http";

const changeDateSchema = z.object({ startedAt: z.string().min(1, "Choose a session date.") });

/** Moves the session to the day it was played. */
export async function PATCH(
  request: Request,
  context: { params: Promise<{ groupId: string; sessionId: string }> },
) {
  return withApiV1(async () => {
    const { groupId, sessionId } = await context.params;
    const access = await getApiGroupAccess(request, groupId);
    const { startedAt } = changeDateSchema.parse(await parseJsonBody(request));
    const session = await getOpenPlayService().changeDate(access, { groupId, sessionId, startedAt });
    return apiOk({ session });
  });
}
