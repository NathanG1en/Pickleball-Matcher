import "server-only";

import { z } from "zod";

import { getActionRepository } from "@/app/actions/action-context";
import { ApiHttpError, parseJsonBody, requireApiGroupAction } from "@/app/api/v1/_lib/http";
import { can, type GroupAccess } from "@/lib/auth/group-access";
import { SESSION_REVISION_WINDOW_CLOSED_ERROR } from "@/lib/domain/open-play-service";
import type { PlayerRecord, RoundProposal, SessionRecord } from "@/lib/domain/types";
import { proposalFromKeptLineup } from "@/lib/rounds/kept-lineup";
import { manualCourtSchema } from "@relly/core/validation/session";

export type SessionRouteContext = { params: Promise<{ groupId: string; sessionId: string }> };

/** The group's session, or a 404 when the id belongs to another group. */
async function groupSession(groupId: string, sessionId: string): Promise<SessionRecord> {
  const session = await getActionRepository().getSession(sessionId);
  if (!session || session.groupId !== groupId) throw new ApiHttpError(404, "not_found", "Session not found.");
  return session;
}

/**
 * Organizer access to one session, as `requireSessionOrganizer` does for the web actions. The
 * session, and the round when given, must belong to the group in the address.
 */
export async function requireApiSessionOrganizer(
  request: Request,
  groupId: string,
  sessionId: string,
  roundId?: string,
): Promise<{ access: GroupAccess; session: SessionRecord }> {
  const { access } = await requireApiGroupAction(request, groupId, "organize");
  const session = await groupSession(groupId, sessionId);
  if (roundId) {
    const round = await getActionRepository().getRound(roundId);
    if (!round || round.sessionId !== sessionId) {
      throw new ApiHttpError(404, "not_found", "Round not found in this session.");
    }
  }
  return { access, session };
}

/**
 * Organizer access to one game; once the session ended, whoever may still correct its results.
 * Returns the account making the change.
 */
export async function requireApiMatchEditor(
  request: Request,
  { groupId, sessionId, matchId }: { groupId: string; sessionId: string; matchId: string },
  deniedMessage: string,
  now: Date,
): Promise<string | null> {
  const { access } = await requireApiGroupAction(request, groupId, "view_session");
  const session = await groupSession(groupId, sessionId);
  const repository = getActionRepository();
  const match = await repository.getMatch(matchId);
  const round = match ? await repository.getRound(match.roundId) : null;
  if (!round || round.sessionId !== sessionId) throw new ApiHttpError(404, "not_found", "Match not found.");
  const decision = session.status === "completed"
    ? await can(access, "revise_completed_session", { endedAt: session.endedAt, now })
    : await can(access, "organize");
  if (decision.allowed) return access.accountId;
  throw new ApiHttpError(
    403,
    "not_allowed",
    decision.reason === "window_closed" ? SESSION_REVISION_WINDOW_CLOSED_ERROR : deniedMessage,
  );
}

/** Parses a body whose group and session ids come from the address, never from the sender. */
export async function parseSessionBody<T>(
  request: Request,
  schema: z.ZodType<T>,
  ids: { groupId: string; sessionId: string },
): Promise<T> {
  const raw = await parseJsonBody(request);
  return schema.parse({ ...(raw && typeof raw === "object" ? raw : {}), ...ids });
}

/** A lineup sent by the app: only who plays where counts, so its scores are not read. */
export const lineupSchema = z
  .object({
    courts: z.array(
      z.object({ courtNumber: z.unknown(), team1: z.unknown(), team2: z.unknown() }).pipe(manualCourtSchema),
    ).max(32),
    sitting: z.array(z.string().min(1)).max(128),
    seed: z.number().int().min(0).max(0xffff_ffff),
  })
  .refine(({ courts, sitting }) => {
    const ids = [...courts.flatMap((court) => [...court.team1, ...court.team2]), ...sitting];
    return new Set(ids).size === ids.length;
  }, "All players across courts and sitting must be unique");

export function proposalFromLineup(lineup: z.infer<typeof lineupSchema>): RoundProposal {
  return proposalFromKeptLineup(lineup, lineup.seed);
}

/** The roster as a session screen shows it. Share links and privacy settings stay on the server. */
export function serializeSessionPlayer(player: PlayerRecord) {
  const { guestShareToken, visibilitySettings, competitorId, initialRating, ...shown } = player;
  void guestShareToken;
  void visibilitySettings;
  void competitorId;
  void initialRating;
  return shown;
}

