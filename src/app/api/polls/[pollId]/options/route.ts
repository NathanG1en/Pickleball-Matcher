import { NextResponse } from "next/server";
import { serializePollDetails } from "@/lib/polls/repository";
import { withPollJsonBody } from "@/app/api/polls/route-helpers";
import { addCourtPollOption } from "@/lib/polls/service";

export async function POST(
  request: Request,
  context: { params: Promise<{ pollId: string }> },
) {
  return withPollJsonBody(
    request,
    "Could not add court option.",
    async ({ accountId, deps, body }) => {
      const { pollId } = await context.params;
      const details = await addCourtPollOption(deps, accountId, pollId, body);
      return NextResponse.json(
        { poll: serializePollDetails(details, accountId) },
        { status: 201 },
      );
    },
  );
}
