import { NextResponse } from "next/server";
import { getActionRepository, getActivePlayerAccountId } from "@/app/actions/action-context";
import { getPollRepository, getPushTransport } from "@/lib/polls/context";
import { PollError, serializePollDetails } from "@/lib/polls/repository";
import { toggleCourtPollTimeVote } from "@/lib/polls/service";

export async function POST(
  _request: Request,
  context: { params: Promise<{ pollId: string; suggestionId: string }> },
) {
  const accountId = await getActivePlayerAccountId();
  if (!accountId) {
    return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  }

  const { pollId, suggestionId } = await context.params;

  try {
    const details = await toggleCourtPollTimeVote(
      {
        domainRepo: getActionRepository(),
        pollRepo: getPollRepository(),
        pushTransport: getPushTransport(),
      },
      accountId,
      pollId,
      suggestionId,
    );
    return NextResponse.json({ poll: serializePollDetails(details, accountId) });
  } catch (error) {
    if (error instanceof PollError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    return NextResponse.json({ error: "Could not update time vote." }, { status: 500 });
  }
}
