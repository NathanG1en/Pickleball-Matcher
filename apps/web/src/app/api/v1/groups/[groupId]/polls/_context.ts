import { getActionRepository } from "@/app/actions/action-context";
import { ApiHttpError, requireApiPlayer } from "@/app/api/v1/_lib/http";
import { getPollRepository, getPushTransport } from "@/lib/polls/context";
import type { PollServiceDeps } from "@/lib/polls/service";

export type PollRouteContext = { params: Promise<{ groupId: string; pollId: string }> };

export function pollDeps(): PollServiceDeps {
  return { domainRepo: getActionRepository(), pollRepo: getPollRepository(), pushTransport: getPushTransport() };
}

/** The signed-in player and a poll that belongs to the group in the address. The service decides what they may do. */
export async function requireGroupPoll(request: Request, context: PollRouteContext) {
  const { groupId, pollId } = await context.params;
  const accountId = await requireApiPlayer(request);
  const deps = pollDeps();
  const poll = await deps.pollRepo.getPoll(pollId);
  if (!poll || poll.groupId !== groupId) throw new ApiHttpError(404, "not_found", "Poll not found.");
  return { accountId, deps, groupId, pollId };
}
