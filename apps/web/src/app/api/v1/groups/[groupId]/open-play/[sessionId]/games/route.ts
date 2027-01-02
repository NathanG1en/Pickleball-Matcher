import { z } from "zod";

import {
  apiOk,
  apiWriteRequest,
  getApiGroupAccess,
  getOpenPlayService,
  parseJsonBody,
  withApiV1,
} from "@/app/api/v1/_lib/http";

const submitGameSchema = z.object({
  team1PlayerIds: z.array(z.string().min(1)).min(1).max(2),
  team2PlayerIds: z.array(z.string().min(1)).min(1).max(2),
  team1Score: z.number().int().min(0).max(99),
  team2Score: z.number().int().min(0).max(99),
  courtNumber: z.number().int().min(1).max(20).optional(),
  repeatWindowMs: z.number().int().min(0).max(300_000).optional(),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ groupId: string; sessionId: string }> },
) {
  return withApiV1(async () => {
    const { groupId, sessionId } = await context.params;
    const access = await getApiGroupAccess(request, groupId);
    const body = submitGameSchema.parse(await parseJsonBody(request));
    const result = await getOpenPlayService().submitGame(access, {
      groupId,
      sessionId,
      ...body,
    }, apiWriteRequest(request, access.accountId));
    return apiOk(result, 201);
  });
}
