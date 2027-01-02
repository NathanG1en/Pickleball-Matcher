import { getActionRepository } from "@/app/actions/action-context";
import { cancelPartnerRequest, decidePartnerRequest, partnerRequestContext, partnerRequestView } from "@/app/actions/partner-request-context";
import { apiOk, parseJsonBody, requireApiGroupAction, withApiV1 } from "@/app/api/v1/_lib/http";
import { z } from "zod";
type RequestRouteContext = { params: Promise<{ groupId: string; sessionId: string; requestId: string }> };

const decisionBodySchema = z.object({ decision: z.enum(["approved", "declined"]) });

/** An organizer approves or declines a request. */
export async function PATCH(request: Request, context: RequestRouteContext) {
  return withApiV1(async () => {
    const { groupId, sessionId, requestId } = await context.params;
    const { access } = await requireApiGroupAction(request, groupId, "organize");
    const { decision } = decisionBodySchema.parse(await parseJsonBody(request));
    const requests = await partnerRequestContext(getActionRepository(), groupId, sessionId, async () => access);
    await decidePartnerRequest(requests, requestId, decision);
    return apiOk(await partnerRequestView(requests));
  });
}

/** A player takes back their own request. */
export async function DELETE(request: Request, context: RequestRouteContext) {
  return withApiV1(async () => {
    const { groupId, sessionId, requestId } = await context.params;
    const { access } = await requireApiGroupAction(request, groupId, "view_session");
    const requests = await partnerRequestContext(getActionRepository(), groupId, sessionId, async () => access);
    await cancelPartnerRequest(requests, requestId);
    return apiOk(await partnerRequestView(requests));
  });
}
