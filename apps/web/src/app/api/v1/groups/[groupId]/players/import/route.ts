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
    await requireApiGroupAction(request, groupId, "organize");
    const body = importSchema.parse(await parseJsonBody(request));
    const service = getRosterService();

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
