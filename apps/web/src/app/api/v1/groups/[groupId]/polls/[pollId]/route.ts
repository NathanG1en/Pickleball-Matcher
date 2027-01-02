import { getActionRepository } from "@/app/actions/action-context";
import { ApiHttpError, apiOk, requireApiPlayer, withApiV1 } from "@/app/api/v1/_lib/http";
import { getPollRepository, getPushTransport } from "@/lib/polls/context";
import { serializePollDetails } from "@/lib/polls/details";
import { PollError } from "@/lib/polls/errors";
import { deleteCourtPoll, getCourtPollForViewer } from "@/lib/polls/service";

export async function GET(
  request: Request,
  context: { params: Promise<{ groupId: string; pollId: string }> },
) {
  return withApiV1(async () => {
    const { pollId } = await context.params;
    const accountId = await requireApiPlayer(request);
    try {
      const viewer = await getCourtPollForViewer(
        {
          domainRepo: getActionRepository(),
          pollRepo: getPollRepository(),
          pushTransport: getPushTransport(),
        },
        accountId,
        pollId,
      );
      return apiOk({
        poll: {
          ...serializePollDetails(viewer.details, accountId),
          canConfirm: viewer.isHost,
          canDelete: viewer.canDelete,
        },
      });
    } catch (err) {
      if (err instanceof PollError) {
        throw new ApiHttpError(err.httpStatus, "poll_error", err.message);
      }
      throw err;
    }
  });
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ groupId: string; pollId: string }> },
) {
  return withApiV1(async () => {
    const { pollId } = await context.params;
    const accountId = await requireApiPlayer(request);
    try {
      await deleteCourtPoll(
        {
          domainRepo: getActionRepository(),
          pollRepo: getPollRepository(),
          pushTransport: getPushTransport(),
        },
        accountId,
        pollId,
      );
      return apiOk({ deleted: true as const });
    } catch (err) {
      if (err instanceof PollError) {
        throw new ApiHttpError(err.httpStatus, "poll_error", err.message);
      }
      throw err;
    }
  });
}
