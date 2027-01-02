import "server-only";

import { randomUUID } from "node:crypto";

import { can, type GroupAccess } from "@/lib/auth/group-access";
import { DomainError } from "@/lib/domain/errors";
import { PartnerRequestService } from "@/lib/domain/partner-request-service";
import type { DomainRepository } from "@/lib/domain/repositories";
import type { PartnerRequestView, SessionRecord } from "@/lib/domain/types";

/** Partner requests as the web actions and the mobile API both serve them: who is asking, and what they may see. */
export type PartnerRequestContext = { repository: DomainRepository; session: SessionRecord; playerId: string | null; canManage: boolean };

export async function partnerRequestContext(
  repository: DomainRepository,
  groupId: string,
  sessionId: string,
  accessTo: () => Promise<GroupAccess>,
): Promise<PartnerRequestContext> {
  const session = await repository.getSession(sessionId);
  if (!session || session.groupId !== groupId) throw new DomainError("NOT_FOUND", "Session not found.");
  if (session.type === "open_play") throw new DomainError("INVALID_STATE", "Partner requests are available in normal sessions only.");
  const access = await accessTo();
  const player = await access.actingPlayer();
  const canManage = (await can(access, "organize")).allowed;
  if (!player && !canManage) throw new DomainError("INVALID_STATE", "You must belong to this group to view partner requests.");
  return { repository, session, playerId: player?.id ?? null, canManage };
}

export async function partnerRequestView(context: PartnerRequestContext): Promise<PartnerRequestView> {
  const [session, requests, players, attendance] = await Promise.all([
    context.repository.getSession(context.session.id), context.repository.listPartnerRequests(context.session.id),
    context.repository.listPlayers(context.session.groupId), context.repository.listAttendance(context.session.id),
  ]);
  if (!session) throw new DomainError("NOT_FOUND", "Session not found.");
  const activeIds = new Set(players.filter(player => player.active).map(player => player.id));
  return { session,
    players: players.map(({ id, name }) => ({ id, name })),
    presentPlayerIds: attendance.filter(row => row.leftRound === null && row.joinedRound <= session.currentRoundNumber + 1 && activeIds.has(row.playerId)).map(row => row.playerId),
    requests: context.canManage ? requests : requests.filter(request => request.requesterPlayerId === context.playerId || request.partnerPlayerId === context.playerId) };
}

export function partnerRequestService(repository: DomainRepository): PartnerRequestService {
  return new PartnerRequestService(repository, { now: () => new Date(), nextRequestId: () => `request_${randomUUID()}` });
}

export async function submitPartnerRequest(context: PartnerRequestContext, partnerPlayerId: string): Promise<void> {
  if (!context.playerId) throw new DomainError("INVALID_STATE", "Join this session as a player before requesting a partner.");
  await partnerRequestService(context.repository).submit(context.session.id, context.playerId, partnerPlayerId);
}

export async function cancelPartnerRequest(context: PartnerRequestContext, requestId: string): Promise<void> {
  if (!context.playerId) throw new DomainError("INVALID_STATE", "Only the requester can cancel this request.");
  await partnerRequestService(context.repository).cancel(context.session.id, requestId, context.playerId);
}

export async function decidePartnerRequest(context: PartnerRequestContext, requestId: string, decision: "approved" | "declined"): Promise<void> {
  if (!context.canManage) throw new DomainError("INVALID_STATE", "Only group organizers can approve or decline requests.");
  await partnerRequestService(context.repository).decide(context.session.id, requestId, decision);
}
