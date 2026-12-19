import { NextResponse } from "next/server";
import { getActionRepository, getActivePlayerAccountId } from "@/app/actions/action-context";
import { getPollRepository, getPushTransport } from "@/lib/polls/context";
import { PollError, serializePollDetails } from "@/lib/polls/repository";
import { deleteCourtPoll, getCourtPollForViewer } from "@/lib/polls/service";

export async function GET(
  _request: Request,
  context: { params: Promise<{ pollId: string }> },
) {
  const accountId = await getActivePlayerAccountId();
  if (!accountId) {
    return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  }

  const { pollId } = await context.params;

  try {
    const { details, isHost, canDelete } = await getCourtPollForViewer(
      {
        domainRepo: getActionRepository(),
        pollRepo: getPollRepository(),
        pushTransport: getPushTransport(),
      },
      accountId,
      pollId,
    );
    return NextResponse.json({
      poll: serializePollDetails(details, accountId),
      isHost,
      canDelete,
    });
  } catch (error) {
    if (error instanceof PollError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    return NextResponse.json({ error: "Could not load court poll." }, { status: 500 });
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ pollId: string }> },
) {
  const accountId = await getActivePlayerAccountId();
  if (!accountId) {
    return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  }

  const { pollId } = await context.params;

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
    return NextResponse.json({ deleted: true });
  } catch (error) {
    if (error instanceof PollError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    return NextResponse.json({ error: "Could not delete court poll." }, { status: 500 });
  }
}
