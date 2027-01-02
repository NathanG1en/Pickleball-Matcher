import { z } from "zod";

import {
  apiOk,
  getApiGroupAccess,
  getOpenPlayService,
  parseJsonBody,
  withApiV1,
} from "@/app/api/v1/_lib/http";

const startOpenPlaySchema = z.object({
  name: z.string().trim().max(80).nullable().optional(),
  startedAt: z.string().nullable().optional(),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ groupId: string }> },
) {
  return withApiV1(async () => {
    const { groupId } = await context.params;
    const access = await getApiGroupAccess(request, groupId);
    const body = startOpenPlaySchema.parse(await parseJsonBody(request));
    const session = await getOpenPlayService().start(access, {
      groupId,
      name: body.name ?? undefined,
      startedAt: body.startedAt ?? undefined,
    });
    return apiOk({ session }, 201);
  });
}
