import { getGroupAdminService } from "@/app/actions/action-context";
import { apiOk, parseJsonBody, requireApiGroupPlayer, withApiV1 } from "@/app/api/v1/_lib/http";
import { transferGroupHostSchema } from "@/lib/validation/group";

const bodySchema = transferGroupHostSchema.omit({ groupId: true });

/** Hands the group to one of its organizers. */
export async function POST(request: Request, context: { params: Promise<{ groupId: string }> }) {
  return withApiV1(async () => {
    const { groupId } = await context.params;
    const { access } = await requireApiGroupPlayer(request, groupId);
    const { playerId, confirmationName } = bodySchema.parse(await parseJsonBody(request));
    await getGroupAdminService().transferHost(access, playerId, confirmationName);
    return apiOk({ transferred: true as const });
  });
}
