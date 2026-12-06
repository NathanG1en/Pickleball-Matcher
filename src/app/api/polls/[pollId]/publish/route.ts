import { NextResponse } from "next/server";
import { getActionRepository, getActivePlayerAccountId } from "@/app/actions/action-context";
import { getPollRepository, getPushTransport } from "@/lib/polls/context";
import { PollError, serializePollDetails } from "@/lib/polls/repository";
import { publishCourtPoll } from "@/lib/polls/service";

export async function POST(
  _request: Request,
  context: { params: Promise<{ pollId: string }> },
) {
  const accountId = await getActivePlayerAccountId();
  if (!accountId) {
    return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  }

  const { pollId } = await context.params;

  try {
    const result = await publishCourtPoll(
      {
        domainRepo: getActionRepository(),
        pollRepo: getPollRepository(),
        pushTransport: getPushTransport(),
      },
      accountId,
      pollId,
    );
    return NextResponse.json({
      poll: serializePollDetails(result.details, accountId),
      notification: result.notification,
    });
  } catch (error) {
    if (error instanceof PollError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    return NextResponse.json({ error: "Could not publish court poll." }, { status: 500 });
  }
}
