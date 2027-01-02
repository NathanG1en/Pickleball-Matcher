import { z } from "zod";

import { getRosterService } from "@/app/actions/action-context";
import { normalizeInitialRating } from "@/lib/domain/rating-display";
import {
  apiOk,
  parseJsonBody,
  requireApiGroupAction,
  withApiV1,
} from "@/app/api/v1/_lib/http";

const importSchema = z.object({
  /** Also checks everyone in to this session. */
  sessionId: z.string().min(1).optional(),
  entries: z
    .array(
      z.object({
        name: z.string().trim().min(1).max(48),
        gender: z.enum(["male", "female"]).nullable().optional(),
        rating: z.number().optional(),
      }),
    )
    .min(1)
    .max(50),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ groupId: string }> },
) {
  return withApiV1(async () => {
    const { groupId } = await context.params;
    const { accountId } = await requireApiGroupAction(request, groupId, "organize");
    const body = importSchema.parse(await parseJsonBody(request));
    const service = getRosterService();

    if (body.sessionId) {
      const entries = body.entries.map((entry) => ({
        kind: "guest" as const,
        name: entry.name,
        gender: entry.gender ?? null,
        initialRating: normalizeInitialRating(entry.rating ?? 3.5),
      }));
      const { addedCount, skippedCount, errors } = await service.importPlayers(groupId, body.sessionId, entries, accountId);
      return apiOk({ addedCount, skippedCount, errors }, 201);
    }

    let addedCount = 0;
    for (const entry of body.entries) {
      await service.createGuest(groupId, {
        name: entry.name,
        gender: entry.gender ?? null,
        initialRating:
          entry.rating !== undefined ? normalizeInitialRating(entry.rating) : 1000,
      });
      addedCount += 1;
    }

    return apiOk({ addedCount }, 201);
  });
}
