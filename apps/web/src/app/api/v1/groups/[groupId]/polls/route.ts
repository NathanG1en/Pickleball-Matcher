import { getPollRepository } from "@/lib/polls/context";
import { apiOk, requireApiGroupAction, withApiV1 } from "@/app/api/v1/_lib/http";

export async function GET(
  request: Request,
  context: { params: Promise<{ groupId: string }> },
) {
  return withApiV1(async () => {
    const { groupId } = await context.params;
    await requireApiGroupAction(request, groupId, "view_session");
    const polls = await getPollRepository().listGroupPolls(groupId);
    return apiOk({ polls });
  });
}
