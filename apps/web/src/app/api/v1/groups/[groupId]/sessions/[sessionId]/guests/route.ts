import { getSessionAdminService } from "@/app/actions/action-context";
import { apiOk, withApiV1 } from "@/app/api/v1/_lib/http";
import { parseSessionBody, requireApiSessionOrganizer, type SessionRouteContext } from "@/app/api/v1/_lib/sessions";
import { addSessionGuestSchema } from "@relly/core/validation/session";

/** Adds a new guest to the roster and checks them in together. */
export async function POST(request: Request, context: SessionRouteContext) {
  return withApiV1(async () => {
    const ids = await context.params;
    const { session } = await requireApiSessionOrganizer(request, ids.groupId, ids.sessionId);
    const input = await parseSessionBody(request, addSessionGuestSchema, ids);
    const player = await getSessionAdminService().addGuest(session, {
      name: input.guestName,
      gender: input.gender,
      initialRating: input.initialRating,
    });
    return apiOk({ player: { id: player.id, name: player.name } }, 201);
  });
}
