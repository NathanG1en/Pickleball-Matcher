import { NextResponse } from "next/server";
import { serializePollDetails } from "@/lib/polls/repository";
import { withPollAuth } from "@/app/api/polls/route-helpers";
import { publishCourtPoll } from "@/lib/polls/service";
import { optionalTimeZoneSchema } from "@/lib/polls/validation";

export async function POST(
  request: Request,
  context: { params: Promise<{ pollId: string }> },
) {
  return withPollAuth("Could not publish court poll.", async ({ accountId, deps }) => {
    const { pollId } = await context.params;

    let timeZone: string | undefined;
    const rawBody = await request.text().catch(() => "");
    if (rawBody.trim().length > 0) {
      try {
        const parsedBody = JSON.parse(rawBody) as { timeZone?: unknown };
        if (
          typeof parsedBody === "object" &&
          parsedBody !== null &&
          parsedBody.timeZone !== undefined
        ) {
          const parsedTz = optionalTimeZoneSchema.safeParse(parsedBody.timeZone);
          if (parsedTz.success) {
            timeZone = parsedTz.data;
          }
        }
      } catch {
        // Ignore malformed JSON body for backward compatibility with no-body callers.
      }
    }

    const result = await publishCourtPoll(deps, accountId, pollId, { timeZone });
    return NextResponse.json({
      poll: serializePollDetails(result.details, accountId),
      notification: result.notification,
    });
  });
}
