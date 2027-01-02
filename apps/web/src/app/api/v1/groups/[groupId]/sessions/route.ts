import { randomUUID } from "node:crypto";

import { getActionSessionService } from "@/app/actions/action-context";
import { startSessionSchema } from "@relly/core/validation/session";
import {
  apiOk,
  parseJsonBody,
  requireApiGroupAction,
  withApiV1,
} from "@/app/api/v1/_lib/http";

export async function POST(
  request: Request,
  context: { params: Promise<{ groupId: string }> },
) {
  return withApiV1(async () => {
    const { groupId } = await context.params;
    await requireApiGroupAction(request, groupId, "organize");
    const raw = (await parseJsonBody(request)) as Record<string, unknown>;
    const idempotencyKey =
      typeof raw.idempotencyKey === "string" && raw.idempotencyKey.trim().length > 0
        ? raw.idempotencyKey.trim()
        : randomUUID();
    const input = startSessionSchema.parse({
      groupId,
      courtCount: raw.courtCount,
      courtPlayerCounts: raw.courtPlayerCounts,
      playerIds: raw.playerIds,
      stayTogetherPairs: raw.stayTogetherPairs,
      idempotencyKey,
    });
    const session = await getActionSessionService().startSession({
      ...input,
      courtPlayerCounts: input.courtPlayerCounts as readonly (2 | 3 | 4)[] | undefined,
    });
    return apiOk({ session }, 201);
  });
}
