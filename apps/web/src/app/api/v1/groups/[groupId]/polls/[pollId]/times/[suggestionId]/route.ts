import { apiOk, withApiV1 } from "@/app/api/v1/_lib/http";
import { deleteCourtPollTimeSuggestion } from "@/lib/polls/service";
import { requireGroupPoll } from "../../../_context";
import { flattenPollDetail } from "../../../_flatten";

type Context = { params: Promise<{ groupId: string; pollId: string; suggestionId: string }> };

/** Takes back a time the player suggested. */
export async function DELETE(request: Request, context: Context) {
  return withApiV1(async () => {
    const { accountId, deps, pollId } = await requireGroupPoll(request, context);
    const { suggestionId } = await context.params;
    const details = await deleteCourtPollTimeSuggestion(deps, accountId, pollId, suggestionId);
    return apiOk({ poll: flattenPollDetail(details, accountId) });
  });
}
