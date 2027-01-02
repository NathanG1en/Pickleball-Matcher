import {
  apiOk,
  getApiGroupAccess,
  getOpenPlayService,
  withApiV1,
} from "@/app/api/v1/_lib/http";

/** Checks a player out, whether they leave or someone removes them. */
export async function DELETE(
  request: Request,
  context: { params: Promise<{ groupId: string; sessionId: string; playerId: string }> },
) {
  return withApiV1(async () => {
    const { groupId, sessionId, playerId } = await context.params;
    const access = await getApiGroupAccess(request, groupId);
    const session = await getOpenPlayService().removePlayer(access, { groupId, sessionId, playerId });
    return apiOk({ session });
  });
}
