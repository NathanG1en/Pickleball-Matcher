import { getSessionAdminService } from "@/app/actions/action-context";
import { apiOk, requireApiGroupAction, withApiV1 } from "@/app/api/v1/_lib/http";

/** Starts a new session like this one, with the players who were there at its end. */
export async function POST(request: Request, context: { params: Promise<{ groupId: string; sessionId: string }> }) {
  return withApiV1(async () => {
    const { groupId, sessionId } = await context.params;
    await requireApiGroupAction(request, groupId, "organize");
    const session = await getSessionAdminService().duplicate(groupId, sessionId);
    return apiOk({ session: { id: session.id, type: session.type ?? "structured" } }, 201);
  });
}
