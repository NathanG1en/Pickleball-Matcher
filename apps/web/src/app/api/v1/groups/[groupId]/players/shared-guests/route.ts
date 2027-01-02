import { getRosterService } from "@/app/actions/action-context";
import { apiOk, requireApiGroupAction, withApiV1 } from "@/app/api/v1/_lib/http";

/** Guests from the other groups this organizer runs, to add or link here. */
export async function GET(request: Request, context: { params: Promise<{ groupId: string }> }) {
  return withApiV1(async () => {
    const { groupId } = await context.params;
    const { accountId } = await requireApiGroupAction(request, groupId, "organize");
    return apiOk({ guests: await getRosterService().sharedGroupGuests(groupId, accountId) });
  });
}
