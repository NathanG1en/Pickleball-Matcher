import {
  ApiHttpError,
  apiOk,
  parseJsonBody,
  requireApiGroupAction,
  requireApiPlayer,
  withApiV1,
} from "@/app/api/v1/_lib/http";
import { can } from "@/lib/auth/group-access";
import { pollsVisibleTo } from "@/lib/groups/dashboard-view";
import { selectActiveOrUpcomingPolls } from "@/lib/polls/active";
import { createCourtPoll } from "@/lib/polls/service";
import { pollDeps } from "./_context";
import { flattenPollDetail } from "./_flatten";

type Context = { params: Promise<{ groupId: string }> };

/** The polls this player may see, and which of them belong above the group's tabs, in order. */
export async function GET(request: Request, context: Context) {
  return withApiV1(async () => {
    const { groupId } = await context.params;
    const { access, accountId } = await requireApiGroupAction(request, groupId, "view_session");
    const isOrganizer = (await can(access, "organize")).allowed;
    const visible = pollsVisibleTo(await pollDeps().pollRepo.listGroupPolls(groupId), { isOrganizer, accountId });
    return apiOk({
      polls: visible.map((item) => flattenPollDetail(item, accountId)),
      activePollIds: selectActiveOrUpcomingPolls(visible).map((item) => item.poll.id),
    });
  });
}

export async function POST(request: Request, context: Context) {
  return withApiV1(async () => {
    const { groupId } = await context.params;
    const accountId = await requireApiPlayer(request);
    const raw = await parseJsonBody(request);
    if (!raw || typeof raw !== "object") throw new ApiHttpError(422, "invalid", "Invalid poll details.");
    const result = await createCourtPoll(pollDeps(), accountId, { ...raw, groupId });
    return apiOk({ poll: flattenPollDetail(result.details, accountId), notification: result.notification ?? null }, 201);
  });
}
