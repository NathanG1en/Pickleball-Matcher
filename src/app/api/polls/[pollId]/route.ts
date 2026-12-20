import { NextResponse } from "next/server";
import { serializePollDetails } from "@/lib/polls/repository";
import { withPollAuth } from "@/app/api/polls/route-helpers";
import { deleteCourtPoll, getCourtPollForViewer } from "@/lib/polls/service";

export async function GET(
  _request: Request,
  context: { params: Promise<{ pollId: string }> },
) {
  return withPollAuth("Could not load court poll.", async ({ accountId, deps }) => {
    const { pollId } = await context.params;
    const { details, isHost, canDelete } = await getCourtPollForViewer(deps, accountId, pollId);
    return NextResponse.json({
      poll: serializePollDetails(details, accountId),
      isHost,
      canDelete,
    });
  });
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ pollId: string }> },
) {
  return withPollAuth("Could not delete court poll.", async ({ accountId, deps }) => {
    const { pollId } = await context.params;
    await deleteCourtPoll(deps, accountId, pollId);
    return NextResponse.json({ deleted: true });
  });
}
