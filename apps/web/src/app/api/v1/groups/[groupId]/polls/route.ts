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
import { PollError } from "@/lib/polls/errors";
import { createCourtPoll } from "@/lib/polls/service";
import { flattenPollDetail } from "./_flatten";

export async function GET(
  request: Request,
  context: { params: Promise<{ groupId: string }> },
) {
  return withApiV1(async () => {
    const { groupId } = await context.params;
    const { accountId } = await requireApiGroupAction(request, groupId, "view_session");
    const polls = await getPollRepository().listGroupPolls(groupId);
    return apiOk({
      polls: polls.map((item) => flattenPollDetail(item, accountId)),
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
    const raw = (await parseJsonBody(request)) as Record<string, unknown>;
    const domainRepo = getActionRepository();

    let audienceAccountIds = Array.isArray(raw.audienceAccountIds)
      ? (raw.audienceAccountIds as string[])
      : undefined;
    if (!audienceAccountIds || audienceAccountIds.length === 0) {
      const players = await domainRepo.listPlayers(groupId);
      audienceAccountIds = Array.from(
        new Set([
          accountId,
          ...players.map((p) => p.accountId).filter((id): id is string => Boolean(id)),
        ]),
      );
    }

    const payload = {
      ...raw,
      groupId,
      publishImmediately:
        typeof raw.publishImmediately === "boolean"
          ? raw.publishImmediately
          : typeof raw.publish === "boolean"
            ? raw.publish
            : true,
      audienceAccountIds,
    };

    try {
      const result = await createCourtPoll(
        {
          domainRepo,
          pollRepo: getPollRepository(),
          pushTransport: getPushTransport(),
        },
        accountId,
        payload,
      );
      return apiOk({ poll: flattenPollDetail(result.details, accountId) }, 201);
    } catch (err) {
      if (err instanceof PollError) {
        throw new ApiHttpError(err.httpStatus, "poll_error", err.message);
      }
      throw err;
    }
  });
}
