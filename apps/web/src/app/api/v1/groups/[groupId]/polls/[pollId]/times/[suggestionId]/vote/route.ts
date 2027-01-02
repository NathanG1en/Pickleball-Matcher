import { apiOk, withApiV1 } from "@/app/api/v1/_lib/http";
import { toggleCourtPollTimeVote } from "@/lib/polls/service";
import { requireGroupPoll } from "../../../../_context";
import { flattenPollDetail } from "../../../../_flatten";

type Context = { params: Promise<{ groupId: string; pollId: string; suggestionId: string }> };

/** Adds or removes the player's vote for a suggested time. */
export async function POST(request: Request, context: Context) {
  return withApiV1(async () => {
    const { accountId, deps, pollId } = await requireGroupPoll(request, context);
    const { suggestionId } = await context.params;
    const details = await toggleCourtPollTimeVote(deps, accountId, pollId, suggestionId);
    return apiOk({ poll: flattenPollDetail(details, accountId) });
  });
}
