import { z } from "zod";

import {
  apiOk,
  getApiGroupAccess,
  getOpenPlayService,
  parseJsonBody,
  withApiV1,
} from "@/app/api/v1/_lib/http";

const addOpenPlayPlayerSchema = z.object({
  playerId: z.string().min(1, "Player id is required."),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ groupId: string; sessionId: string }> },
) {
  return withApiV1(async () => {
    const { groupId, sessionId } = await context.params;
    const access = await getApiGroupAccess(request, groupId);
    const body = addOpenPlayPlayerSchema.parse(await parseJsonBody(request));
    const session = await getOpenPlayService().addPlayer(access, {
      groupId,
      sessionId,
      playerId: body.playerId,
    });
    return apiOk({ session });
  });
}
