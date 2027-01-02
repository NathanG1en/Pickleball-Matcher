import { getRosterService } from "@/app/actions/action-context";
import { apiOk, parseJsonBody, requireApiGroupPlayer, withApiV1 } from "@/app/api/v1/_lib/http";
import { mergeGuestPlayersSchema } from "@/lib/validation/group";

const bodySchema = mergeGuestPlayersSchema.pick({ sourcePlayerIds: true, mergedName: true }).strict();

/** Folds duplicate guests on this roster into one. */
export async function POST(request: Request, context: { params: Promise<{ groupId: string; playerId: string }> }) {
  return withApiV1(async () => {
    const { groupId, playerId } = await context.params;
    const { access } = await requireApiGroupPlayer(request, groupId);
    const { sourcePlayerIds, mergedName } = bodySchema.parse(await parseJsonBody(request));
    const merged = await getRosterService().mergeGuests(access, playerId, sourcePlayerIds, mergedName);
    return apiOk({ playerId: merged.id });
  });
}
