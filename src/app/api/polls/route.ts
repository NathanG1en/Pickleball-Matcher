import { NextResponse } from "next/server";
import { getActionRepository, getActivePlayerAccountId } from "@/app/actions/action-context";
import { getPollRepository, getPushTransport } from "@/lib/polls/context";
import { PollError, serializePollDetails } from "@/lib/polls/repository";
import { createCourtPoll } from "@/lib/polls/service";

export async function POST(request: Request) {
  const accountId = await getActivePlayerAccountId();
  if (!accountId) {
    return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  try {
    const result = await createCourtPoll(
      {
        domainRepo: getActionRepository(),
        pollRepo: getPollRepository(),
        pushTransport: getPushTransport(),
      },
      accountId,
      body,
    );
    return NextResponse.json(
      {
        poll: serializePollDetails(result.details, accountId),
        notification: result.notification,
      },
      { status: 201 },
    );
  } catch (error) {
    if (error instanceof PollError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    return NextResponse.json({ error: "Could not create court poll." }, { status: 500 });
  }
}
