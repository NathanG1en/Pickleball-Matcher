import { getPlayerAccountService } from "@/app/actions/action-context";
import { apiOk, requireApiPlayer, withApiV1 } from "@/app/api/v1/_lib/http";

export async function POST(
  request: Request,
  context: { params: Promise<{ groupId: string }> },
) {
  return withApiV1(async () => {
    const { groupId } = await context.params;
    const accountId = await requireApiPlayer(request);
    await getPlayerAccountService().joinPublicGroup(accountId, groupId);
    return apiOk({ joined: true, groupId });
  });
}
