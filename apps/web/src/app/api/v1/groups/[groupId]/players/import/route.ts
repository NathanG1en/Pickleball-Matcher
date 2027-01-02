import { z } from "zod";

import { getRosterService } from "@/app/actions/action-context";
import {
  ApiHttpError,
  apiOk,
  getApiGroupAccess,
  parseJsonBody,
  requireApiGroupAction,
  withApiV1,
} from "@/app/api/v1/_lib/http";
import { normalizeInitialRating } from "@/lib/domain/rating-display";
import { entityIdSchema, importPlayerEntrySchema } from "@/lib/validation/group";

type Context = { params: Promise<{ groupId: string }> };

const shorthandGuestEntrySchema = z
  .object({
    name: z.string().trim().min(1, "Player name is required.").max(80, "Name must be 80 characters or fewer."),
    gender: z.enum(["male", "female"]).nullable().optional(),
    rating: z.number().finite().optional(),
  })
  .strict()
  .transform((entry) => ({
    kind: "guest" as const,
    name: entry.name,
    gender: entry.gender ?? null,
    initialRating: normalizeInitialRating(entry.rating ?? 3.5),
  }));

const bodySchema = z
  .object({
    sessionId: entityIdSchema.optional(),
    entries: z
      .array(z.union([importPlayerEntrySchema, shorthandGuestEntrySchema]))
      .min(1, "Select at least one player to import.")
      .max(200, "Import up to 200 players at a time."),
  })
  .strict();

/** The player's other groups, or with `sourceGroupId` that group's players. */
export async function GET(request: Request, context: Context) {
  return withApiV1(async () => {
    const { groupId } = await context.params;
    const { accountId } = await requireApiGroupAction(request, groupId, "organize");
    const service = getRosterService();
    const source = new URL(request.url).searchParams.get("sourceGroupId");
    if (!source) return apiOk({ groups: await service.importableGroups(groupId, accountId), players: [] });
    const sourceGroupId = entityIdSchema.safeParse(source);
    if (!sourceGroupId.success) throw new ApiHttpError(422, "invalid", "Invalid group selection.");
    const access = await getApiGroupAccess(request, sourceGroupId.data, { accountId });
    return apiOk({ groups: [], players: await service.importableGroupPlayers(access, groupId) });
  });
}

/** Adds several accounts, guest profiles and new guests, and with a session checks them in. */
export async function POST(request: Request, context: Context) {
  return withApiV1(async () => {
    const { groupId } = await context.params;
    const { accountId } = await requireApiGroupAction(request, groupId, "organize");
    const body = bodySchema.parse(await parseJsonBody(request));
    const { addedCount, skippedCount, errors } = await getRosterService().importPlayers(
      groupId,
      body.sessionId,
      body.entries,
      accountId,
    );
    return apiOk({ addedCount, skippedCount, errors }, 201);
  });
}
