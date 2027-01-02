import { getSessionAdminService } from "@/app/actions/action-context";
import { apiOk, withApiV1 } from "@/app/api/v1/_lib/http";
import { requireApiSessionOrganizer, type SessionRouteContext } from "@/app/api/v1/_lib/sessions";

/** Starts a new session like this one, with the players who were there at its end. */
export async function POST(request: Request, context: SessionRouteContext) {
  return withApiV1(async () => {
    const { groupId, sessionId } = await context.params;
    await requireApiSessionOrganizer(request, groupId, sessionId);
    const session = await getSessionAdminService().duplicate(groupId, sessionId);
    return apiOk({ session }, 201);
  });
}
