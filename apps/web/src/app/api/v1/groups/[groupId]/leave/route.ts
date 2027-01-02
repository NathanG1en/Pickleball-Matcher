import { getPlayerAccountService } from "@/app/actions/action-context";
import { apiOk, requireApiGroupPlayer, withApiV1 } from "@/app/api/v1/_lib/http";

export async function POST(request: Request, context: { params: Promise<{ groupId: string }> }) {
  return withApiV1(async () => {
    const { groupId } = await context.params;
    const { accountId, access } = await requireApiGroupPlayer(request, groupId);
    await getPlayerAccountService().leaveGroup(access, accountId, groupId);
    return apiOk({ left: true as const });
  });
}
