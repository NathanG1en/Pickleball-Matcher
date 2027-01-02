import { apiOk, parseJsonBody, withApiV1 } from "@/app/api/v1/_lib/http";
import { publishCourtPoll } from "@/lib/polls/service";
import { optionalTimeZoneSchema } from "@/lib/polls/validation";
import { requireGroupPoll, type PollRouteContext } from "../../_context";
import { flattenPollDetail } from "../../_flatten";

/** Opens a draft for voting and alerts the players it asks. */
export async function POST(request: Request, context: PollRouteContext) {
  return withApiV1(async () => {
    const { accountId, deps, pollId } = await requireGroupPoll(request, context);
    // An unknown time zone falls back to the poll's own, as on the web.
    const parsed = optionalTimeZoneSchema.safeParse((await parseJsonBody(request) as { timeZone?: unknown } | null)?.timeZone);
    const result = await publishCourtPoll(deps, accountId, pollId, { timeZone: parsed.success ? parsed.data : undefined });
    return apiOk({ poll: flattenPollDetail(result.details, accountId), notification: result.notification });
  });
}
