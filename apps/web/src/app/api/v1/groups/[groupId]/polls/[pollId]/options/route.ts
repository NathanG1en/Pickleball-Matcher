import { apiOk, parseJsonBody, withApiV1 } from "@/app/api/v1/_lib/http";
import { addCourtPollOption } from "@/lib/polls/service";
import { requireGroupPoll, type PollRouteContext } from "../../_context";
import { flattenPollDetail } from "../../_flatten";

/** Suggests another court, or adds a slot to an open signup. */
export async function POST(request: Request, context: PollRouteContext) {
  return withApiV1(async () => {
    const { accountId, deps, pollId } = await requireGroupPoll(request, context);
    const details = await addCourtPollOption(deps, accountId, pollId, await parseJsonBody(request));
    return apiOk({ poll: flattenPollDetail(details, accountId) }, 201);
  });
}
