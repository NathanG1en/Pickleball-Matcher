import { z } from "zod";

import {
  apiOk,
  getApiGroupAccess,
  getOpenPlayService,
  parseJsonBody,
  withApiV1,
} from "@/app/api/v1/_lib/http";

const updateGameSchema = z.object({
  team1PlayerIds: z.array(z.string().min(1)).min(1).max(2),
  team2PlayerIds: z.array(z.string().min(1)).min(1).max(2),
  team1Score: z.number().int().min(0).max(99),
  team2Score: z.number().int().min(0).max(99),
  expectedVersion: z.number().int().min(1).optional(),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ groupId: string; sessionId: string; matchId: string }> },
) {
  return withApiV1(async () => {
    const { groupId, sessionId, matchId } = await context.params;
    const access = await getApiGroupAccess(request, groupId);
    const body = updateGameSchema.parse(await parseJsonBody(request));
    const result = await getOpenPlayService().updateGame(access, {
      groupId,
      sessionId,
      matchId,
      ...body,
    });
    return apiOk(result);
  });
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ groupId: string; sessionId: string; matchId: string }> },
) {
  return withApiV1(async () => {
    const { groupId, sessionId, matchId } = await context.params;
    const access = await getApiGroupAccess(request, groupId);
    const result = await getOpenPlayService().deleteGame(access, {
      groupId,
      sessionId,
      matchId,
    });
    return apiOk(result);
  });
}
