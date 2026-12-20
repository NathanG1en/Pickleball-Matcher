import { NextResponse } from "next/server";
import { serializePollDetails } from "@/lib/polls/repository";
import { withPollJsonBody } from "@/app/api/polls/route-helpers";
import { suggestCourtPollTime } from "@/lib/polls/service";

export async function POST(
  request: Request,
  context: { params: Promise<{ pollId: string }> },
) {
  return withPollJsonBody(
    request,
    "Could not suggest a new time.",
    async ({ accountId, deps, body }) => {
      const { pollId } = await context.params;
      const details = await suggestCourtPollTime(deps, accountId, pollId, body);
      return NextResponse.json(
        { poll: serializePollDetails(details, accountId) },
        { status: 201 },
      );
    },
  );
}
