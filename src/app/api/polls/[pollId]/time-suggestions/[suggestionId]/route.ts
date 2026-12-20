import { NextResponse } from "next/server";
import { serializePollDetails } from "@/lib/polls/repository";
import { withPollAuth } from "@/app/api/polls/route-helpers";
import { deleteCourtPollTimeSuggestion } from "@/lib/polls/service";

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ pollId: string; suggestionId: string }> },
) {
  return withPollAuth("Could not remove suggested time.", async ({ accountId, deps }) => {
    const { pollId, suggestionId } = await context.params;
    const details = await deleteCourtPollTimeSuggestion(deps, accountId, pollId, suggestionId);
    return NextResponse.json({ poll: serializePollDetails(details, accountId) });
  });
}
