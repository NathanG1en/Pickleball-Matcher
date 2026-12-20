import { NextResponse } from "next/server";
import { serializePollDetails } from "@/lib/polls/repository";
import { withPollAuth } from "@/app/api/polls/route-helpers";
import { toggleCourtPollTimeVote } from "@/lib/polls/service";

export async function POST(
  _request: Request,
  context: { params: Promise<{ pollId: string; suggestionId: string }> },
) {
  return withPollAuth("Could not update time vote.", async ({ accountId, deps }) => {
    const { pollId, suggestionId } = await context.params;
    const details = await toggleCourtPollTimeVote(deps, accountId, pollId, suggestionId);
    return NextResponse.json({ poll: serializePollDetails(details, accountId) });
  });
}
