import { getActionRepository } from "@/app/actions/action-context";
import {
  ApiHttpError,
  apiOk,
  parseJsonBody,
  requireApiPlayer,
  withApiV1,
} from "@/app/api/v1/_lib/http";
import { getPollRepository, getPushTransport } from "@/lib/polls/context";
import { PollError } from "@/lib/polls/errors";
import { confirmCourtPoll } from "@/lib/polls/service";
import { flattenPollDetail } from "../../_flatten";

export async function POST(
  request: Request,
  context: { params: Promise<{ groupId: string; pollId: string }> },
) {
  return withApiV1(async () => {
    const { pollId } = await context.params;
    const accountId = await requireApiPlayer(request);
    const body = await parseJsonBody(request);
    try {
      const result = await confirmCourtPoll(
        {
          domainRepo: getActionRepository(),
          pollRepo: getPollRepository(),
          pushTransport: getPushTransport(),
        },
        accountId,
        pollId,
        body,
      );
      return apiOk({ poll: flattenPollDetail(result.details, accountId) });
    } catch (err) {
      if (err instanceof PollError) {
        throw new ApiHttpError(err.httpStatus, "poll_error", err.message);
      }
      throw err;
    }
  });
}
