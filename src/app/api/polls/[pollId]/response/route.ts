import { NextResponse } from "next/server";
import { serializePollDetails } from "@/lib/polls/repository";
import { withPollJsonBody } from "@/app/api/polls/route-helpers";
import { submitCourtPollResponse } from "@/lib/polls/service";

export async function PUT(
  request: Request,
  context: { params: Promise<{ pollId: string }> },
) {
  return withPollJsonBody(
    request,
    "Could not save your vote.",
    async ({ accountId, deps, body }) => {
      const { pollId } = await context.params;
      const details = await submitCourtPollResponse(deps, accountId, pollId, body);
      return NextResponse.json({
        poll: serializePollDetails(details, accountId),
      });
    },
  );
}
