import { NextResponse } from "next/server";
import { serializePollDetails } from "@/lib/polls/repository";
import { withPollJsonBody } from "@/app/api/polls/route-helpers";
import { createCourtPoll } from "@/lib/polls/service";

export async function POST(request: Request) {
  return withPollJsonBody(
    request,
    "Could not create court poll.",
    async ({ accountId, deps, body }) => {
      const result = await createCourtPoll(deps, accountId, body);
      return NextResponse.json(
        {
          poll: serializePollDetails(result.details, accountId),
          notification: result.notification,
        },
        { status: 201 },
      );
    },
  );
}
