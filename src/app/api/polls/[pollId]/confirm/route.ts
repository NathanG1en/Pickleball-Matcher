import { NextResponse } from "next/server";
import { serializePollDetails } from "@/lib/polls/repository";
import { withPollJsonBody } from "@/app/api/polls/route-helpers";
import { confirmCourtPoll } from "@/lib/polls/service";

export async function POST(
  request: Request,
  context: { params: Promise<{ pollId: string }> },
) {
  return withPollJsonBody(
    request,
    "Could not confirm court.",
    async ({ accountId, deps, body }) => {
      const { pollId } = await context.params;
      const result = await confirmCourtPoll(deps, accountId, pollId, body);
      return NextResponse.json({
        poll: serializePollDetails(result.details, accountId),
        notification: result.notification,
      });
    },
  );
}
