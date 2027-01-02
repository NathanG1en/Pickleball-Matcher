"use server";

import { revalidatePath } from "next/cache";
import { getGroupAccess } from "@/app/actions/group-access";
import { getActionRepository } from "./action-context";
import type { ActionResult } from "@/app/actions/action-result";
import { DomainError } from "@/lib/domain/errors";
import type { PartnerRequestView, SessionRecord } from "@/lib/domain/types";
import { partnerRequestContextSchema, submitPartnerRequestSchema, cancelPartnerRequestSchema, decidePartnerRequestSchema } from "@/lib/validation/partner-requests";
import {
  cancelPartnerRequest,
  decidePartnerRequest,
  partnerRequestContext,
  partnerRequestView,
  submitPartnerRequest,
} from "./partner-request-context";

async function resolveContext(groupId: string, sessionId: string) {
  const repository = getActionRepository();
  return partnerRequestContext(repository, groupId, sessionId, async () =>
    getGroupAccess(groupId, { roster: await repository.listPlayers(groupId) }));
}
async function result(operation: () => Promise<PartnerRequestView>): Promise<ActionResult<PartnerRequestView>> {
  try { return { ok: true, data: await operation() }; }
  catch (error) {
    return { ok: false, error: error instanceof DomainError ? error.message : "Unable to update partner requests. Refresh and try again." };
  }
}
function refresh(session: SessionRecord) { revalidatePath(`/g/${session.groupId}/sessions/${session.id}`); }

export async function listPartnerRequestsAction(input: unknown): Promise<ActionResult<PartnerRequestView>> {
  const parsed = partnerRequestContextSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Invalid session." };
  return result(async () => partnerRequestView(await resolveContext(parsed.data.groupId, parsed.data.sessionId)));
}
export async function submitPartnerRequestAction(input: unknown): Promise<ActionResult<PartnerRequestView>> {
  const parsed = submitPartnerRequestSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Choose a valid partner." };
  return result(async () => {
    const context = await resolveContext(parsed.data.groupId, parsed.data.sessionId);
    await submitPartnerRequest(context, parsed.data.partnerPlayerId);
    refresh(context.session);
    return partnerRequestView(context);
  });
}
export async function cancelPartnerRequestAction(input: unknown): Promise<ActionResult<PartnerRequestView>> {
  const parsed = cancelPartnerRequestSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Invalid request." };
  return result(async () => {
    const context = await resolveContext(parsed.data.groupId, parsed.data.sessionId);
    await cancelPartnerRequest(context, parsed.data.requestId);
    refresh(context.session);
    return partnerRequestView(context);
  });
}
export async function decidePartnerRequestAction(input: unknown): Promise<ActionResult<PartnerRequestView>> {
  const parsed = decidePartnerRequestSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Invalid request decision." };
  return result(async () => {
    const context = await resolveContext(parsed.data.groupId, parsed.data.sessionId);
    await decidePartnerRequest(context, parsed.data.requestId, parsed.data.decision);
    refresh(context.session);
    return partnerRequestView(context);
  });
}
