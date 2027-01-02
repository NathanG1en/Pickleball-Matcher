import { apiOk, parseJsonBody, withApiV1 } from "@/app/api/v1/_lib/http";
import { confirmCourtPoll } from "@/lib/polls/service";
import { requireGroupPoll, type PollRouteContext } from "../../_context";
import { flattenPollDetail } from "../../_flatten";

/** Picks the final court, closes voting and alerts the group. */
export async function POST(request: Request, context: PollRouteContext) {
  return withApiV1(async () => {
    const { accountId, deps, pollId } = await requireGroupPoll(request, context);
    const result = await confirmCourtPoll(deps, accountId, pollId, await parseJsonBody(request));
    return apiOk({ poll: flattenPollDetail(result.details, accountId), notification: result.notification });
  });
}
