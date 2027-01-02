import { getActionRepository } from "@/app/actions/action-context";
import { partnerRequestContext, partnerRequestView, submitPartnerRequest } from "@/app/actions/partner-request-context";
import { apiOk, parseJsonBody, requireApiGroupAction, withApiV1 } from "@/app/api/v1/_lib/http";
import type { SessionRouteContext } from "@/app/api/v1/_lib/sessions";
import { z } from "zod";
const submitBodySchema = z.object({ partnerPlayerId: z.string().min(1) });

/** Every request for an organizer; a player sees only the ones they are in. */
export async function GET(request: Request, context: SessionRouteContext) {
  return withApiV1(async () => {
    const { groupId, sessionId } = await context.params;
    const { access } = await requireApiGroupAction(request, groupId, "view_session");
    return apiOk(await partnerRequestView(await partnerRequestContext(getActionRepository(), groupId, sessionId, async () => access)));
  });
}

/** Asks to be paired with someone. The requester is always the player signed in. */
export async function POST(request: Request, context: SessionRouteContext) {
  return withApiV1(async () => {
    const { groupId, sessionId } = await context.params;
    const { access } = await requireApiGroupAction(request, groupId, "view_session");
    const { partnerPlayerId } = submitBodySchema.parse(await parseJsonBody(request));
    const requests = await partnerRequestContext(getActionRepository(), groupId, sessionId, async () => access);
    await submitPartnerRequest(requests, partnerPlayerId);
    return apiOk(await partnerRequestView(requests), 201);
  });
}
