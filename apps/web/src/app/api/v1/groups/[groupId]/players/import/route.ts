import { getRosterService } from "@/app/actions/action-context";
import {
  ApiHttpError,
  apiOk,
  getApiGroupAccess,
  parseJsonBody,
  requireApiGroupAction,
  withApiV1,
} from "@/app/api/v1/_lib/http";
import { entityIdSchema, importPlayersSchema } from "@/lib/validation/group";

type Context = { params: Promise<{ groupId: string }> };

const bodySchema = importPlayersSchema.omit({ groupId: true });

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
