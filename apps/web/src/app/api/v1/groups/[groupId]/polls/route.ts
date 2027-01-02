import { getActionRepository } from "@/app/actions/action-context";
import {
  ApiHttpError,
  apiOk,
  parseJsonBody,
  requireApiGroupAction,
  requireApiPlayer,
  withApiV1,
} from "@/app/api/v1/_lib/http";
import { getPollRepository, getPushTransport } from "@/lib/polls/context";
import { serializePollDetails } from "@/lib/polls/details";
import { PollError } from "@/lib/polls/errors";
import { createCourtPoll } from "@/lib/polls/service";

export async function GET(
  request: Request,
  context: { params: Promise<{ groupId: string }> },
) {
  return withApiV1(async () => {
    const { groupId } = await context.params;
    await requireApiGroupAction(request, groupId, "view_session");
    const polls = await getPollRepository().listGroupPolls(groupId);
    return apiOk({
      polls: polls.map((item) => ({
        id: item.poll.id,
        groupId: item.poll.groupId,
        pollType: item.poll.pollType,
        title: item.poll.title,
        status: item.poll.status,
        playAt: item.poll.playAt.toISOString(),
        votingDeadline: item.poll.votingDeadline.toISOString(),
        confirmedOptionId: item.poll.confirmedOptionId,
        createdAt: item.poll.createdAt.toISOString(),
      })),
    });
  });
}

export async function POST(
  request: Request,
  context: { params: Promise<{ groupId: string }> },
) {
  return withApiV1(async () => {
    const { groupId } = await context.params;
    const accountId = await requireApiPlayer(request);
    const body = (await parseJsonBody(request)) as Record<string, unknown>;
    try {
      const result = await createCourtPoll(
        {
          domainRepo: getActionRepository(),
          pollRepo: getPollRepository(),
          pushTransport: getPushTransport(),
        },
        accountId,
        { ...body, groupId },
      );
      return apiOk({ poll: serializePollDetails(result.details, accountId) }, 201);
    } catch (err) {
      if (err instanceof PollError) {
        throw new ApiHttpError(err.httpStatus, "poll_error", err.message);
      }
      throw err;
    }
  });
}
