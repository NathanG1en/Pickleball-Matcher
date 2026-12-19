import { NextResponse } from "next/server";
import { getActionRepository, getActivePlayerAccountId } from "@/app/actions/action-context";
import { getPollRepository, getPushTransport } from "@/lib/polls/context";
import { PollError, serializePollDetails } from "@/lib/polls/repository";
import { publishCourtPoll } from "@/lib/polls/service";
import { optionalTimeZoneSchema } from "@/lib/polls/validation";

export async function POST(
  request: Request,
  context: { params: Promise<{ pollId: string }> },
) {
  const accountId = await getActivePlayerAccountId();
  if (!accountId) {
    return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  }

  const { pollId } = await context.params;

  let timeZone: string | undefined;
  const rawBody = await request.text().catch(() => "");
  if (rawBody.trim().length > 0) {
    try {
      const parsedBody = JSON.parse(rawBody) as { timeZone?: unknown };
      if (typeof parsedBody === "object" && parsedBody !== null && parsedBody.timeZone !== undefined) {
        const parsedTz = optionalTimeZoneSchema.safeParse(parsedBody.timeZone);
        if (parsedTz.success) {
          timeZone = parsedTz.data;
        }
      }
    } catch {
      // Ignore malformed JSON body for backward compatibility with no-body callers.
    }
  }

  try {
    const result = await publishCourtPoll(
      {
        domainRepo: getActionRepository(),
        pollRepo: getPollRepository(),
        pushTransport: getPushTransport(),
      },
      accountId,
      pollId,
      { timeZone },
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
