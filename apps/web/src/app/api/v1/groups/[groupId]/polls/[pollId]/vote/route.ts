import { apiOk, parseJsonBody, withApiV1 } from "@/app/api/v1/_lib/http";
import { submitCourtPollResponse } from "@/lib/polls/service";
import { requireGroupPoll, type PollRouteContext } from "../../_context";
import { flattenPollDetail } from "../../_flatten";

/** Saves which courts the player can make, or that they can't make it. */
export async function POST(request: Request, context: PollRouteContext) {
  return withApiV1(async () => {
    const { accountId, deps, pollId } = await requireGroupPoll(request, context);
    const details = await submitCourtPollResponse(deps, accountId, pollId, await parseJsonBody(request));
    return apiOk({ poll: flattenPollDetail(details, accountId) });
  });
}
