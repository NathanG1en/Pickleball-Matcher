"use server";

import { domainRefusal, guardAction, runAction } from "@/app/actions/action-result";
import { revalidatePath } from "next/cache";
import {
  getActionRepository,
  getActionSessionService,
  getSessionAdminService,
  requireOrganizer,
} from "@/app/actions/action-context";
import { getGroupAccess } from "@/app/actions/group-access";
import type { ActionResult } from "@/app/actions/auth";
import { canViewGroupSession } from "@/app/actions/session-access";
import type {
  MatchPlayerRecord,
  MatchRecord,
  PlayerRecord,
  RoundProposal,
  RoundRecord,
  SessionRecord,
  StartedRoundRecord,
} from "@/lib/domain/types";
import {
  addSessionGuestSchema,
  changeAttendanceSchema,
  completeRoundSchema,
  deleteSessionSchema,
  duplicateSessionSchema,
  endSessionSchema,
  proposeRoundSchema,
  reshuffleRoundSchema,
  saveAndStartNextRoundSchema,
  startRoundSchema,
  startSessionSchema,
  submitSessionPickupGameSchema,
  updateStayTogetherPairsSchema,
  undoLatestRoundSchema,
  updateCourtConfigSchema,
  updateSessionNameSchema,
  sessionLiveStampSchema,
  setMyAttendanceSchema,
} from "@/lib/validation/session";
import { buildSessionLiveStamp } from "@/lib/sessions/live-stamp";

// Round play goes through SessionService and the other session changes through
// SessionAdminService (#288); these actions check organizer access, call the service and
// refresh pages. A service refusal throws DomainError and runAction shows it (#289).

async function requireSessionOrganizer(groupId: string, sessionId: string, roundId?: string): Promise<SessionRecord> {
  const repository = getActionRepository();
  const [session, round, authError] = await Promise.all([
    repository.getSession(sessionId),
    roundId ? repository.getRound(roundId) : Promise.resolve(null),
    requireOrganizer(groupId).then(() => null, (err: unknown) => err),
  ]);
  if (!session || session.groupId !== groupId) throw new Error("Session not found.");
  if (roundId && (!round || round.sessionId !== sessionId)) throw new Error("Round not found in this session.");
  if (authError) throw authError;
  return session;
}

export async function startSessionAction(
  input: unknown,
): Promise<ActionResult<SessionRecord>> {
  return runAction(input, {
    schema: startSessionSchema,
    invalid: { message: "Please select at least 2 players and choose court sizes that fit.", fieldErrors: true },
    fallback: "Failed to start session",
  }, async (values) => {
    await requireOrganizer(values.groupId);
    const service = getActionSessionService();
    const session = await service.startSession({
      groupId: values.groupId,
      courtCount: values.courtCount,
      courtPlayerCounts: values.courtPlayerCounts as (2 | 3 | 4)[] | undefined,
      playerIds: values.playerIds,
      stayTogetherPairs: values.stayTogetherPairs,
    });
    revalidatePath(`/g/${values.groupId}`);
    return { ok: true, data: session };
  });
}

export async function updateStayTogetherPairsAction(input: unknown): Promise<ActionResult<SessionRecord>> {
  return runAction(input, {
    schema: updateStayTogetherPairsSchema,
    invalid: "Choose valid Stay Together pairs.",
    fallback: "Unable to save Stay Together pairs.",
  }, async (values) => {
    const [session, authError] = await Promise.all([
      getActionRepository().getSession(values.sessionId),
      requireOrganizer(values.groupId).then(() => null, (err: unknown) => err),
    ]);
    if (!session || session.groupId !== values.groupId) return { ok: false, error: "Session not found." };
    if (authError) throw authError;
    const updated = await getActionSessionService().updateStayTogetherPairs(values);
    revalidatePath(`/g/${session.groupId}/sessions/${session.id}`);
    return { ok: true, data: updated };
  });
}

export async function changeAttendanceAction(input: unknown): Promise<ActionResult> {
  return runAction(input, {
    schema: changeAttendanceSchema,
    invalid: { message: "Invalid attendance parameters", fieldErrors: true },
    fallback: "Failed to change attendance",
  }, async (values) => {
    await requireSessionOrganizer(values.groupId, values.sessionId);
    const service = getActionSessionService();
    await service.changeAttendance({
      sessionId: values.sessionId,
      playerId: values.playerId,
      present: values.present,
    });
    revalidatePath(`/g/${values.groupId}/sessions/${values.sessionId}`);
    return { ok: true, data: undefined };
  });
}

export async function addSessionGuestAction(
  input: unknown,
): Promise<ActionResult<PlayerRecord>> {
  return runAction(input, {
    schema: addSessionGuestSchema,
    invalid: { firstIssue: "Invalid parameters", fieldErrors: true },
    fallback: "Failed to add guest to session",
  }, async (values) => {
    const session = await requireSessionOrganizer(values.groupId, values.sessionId);
    const guestPlayer = await getSessionAdminService().addGuest(session, {
      name: values.guestName,
      gender: values.gender,
      initialRating: values.initialRating,
    });
    revalidatePath(`/g/${values.groupId}`);
    revalidatePath(`/g/${values.groupId}/sessions/${session.id}`);
    revalidatePath("/players");
    revalidatePath("/players/groups");
    return { ok: true, data: guestPlayer };
  });
}

export async function updateCourtConfigAction(
  input: unknown,
): Promise<ActionResult<{ session: SessionRecord; proposal?: RoundProposal }>> {
  return runAction(input, {
    schema: updateCourtConfigSchema,
    invalid: { message: "Invalid court configuration parameters", fieldErrors: true },
    fallback: "Failed to update court configuration",
  }, async (values) => {
    await requireSessionOrganizer(values.groupId, values.sessionId);
    const service = getActionSessionService();
    const result = await service.updateCourtConfig({
      sessionId: values.sessionId,
      courtCount: values.courtCount,
      courtPlayerCounts: values.courtPlayerCounts as (2 | 3 | 4)[] | undefined,
    });
    revalidatePath(`/g/${values.groupId}/sessions/${values.sessionId}`);
    return { ok: true, data: result };
  });
}

export async function proposeRoundAction(
  input: unknown,
): Promise<ActionResult<RoundProposal>> {
  return runAction(input, {
    schema: proposeRoundSchema,
    invalid: { message: "Invalid round proposal request", fieldErrors: true },
    fallback: "Failed to generate round proposal",
  }, async (values) => {
    const session = await requireSessionOrganizer(values.groupId, values.sessionId);
    const service = getActionSessionService();
    const proposal = await service.proposeRoundForSession(
      session,
      values.seed,
      values.temperature,
    );
    return { ok: true, data: proposal };
  });
}

export async function startRoundAction(
  input: unknown,
): Promise<ActionResult<RoundRecord>> {
  return runAction(input, {
    schema: startRoundSchema,
    invalid: { message: "Invalid round start parameters", fieldErrors: true },
    fallback: "Failed to start round",
  }, async (values) => {
    const session = await requireSessionOrganizer(values.groupId, values.sessionId);
    const service = getActionSessionService();
    let proposal: RoundProposal;
    if (values.manualCourts && values.manualSitting) {
      proposal = {
        courts: values.manualCourts.map((c) => ({
          courtNumber: c.courtNumber,
          team1: c.team1.length === 2 ? ([c.team1[0], c.team1[1]] as const) : ([c.team1[0]] as const),
          team2: c.team2.length === 2 ? ([c.team2[0], c.team2[1]] as const) : ([c.team2[0]] as const),
          matchType: c.team1.length + c.team2.length === 3 ? "team-vs-one" : c.team1.length === 2 ? "doubles" : "singles",
        })),
        sitting: values.manualSitting,
        seed: values.seed,
        score: 0,
        scoreBreakdown: {
          playingTime: 0,
          consecutiveSit: 0,
          partnerRepeat: 0,
          skillBalance: 0,
          opponentRepeat: 0,
          tieBreak: 0,
          total: 0,
        },
      };
    } else {
      // Re-generate deterministic proposal using seed
      proposal = await service.proposeRoundForSession(
        session,
        values.seed,
      );
    }
    const started = await service.startRound(values.sessionId, proposal, values.sessionVersion);
    revalidatePath(`/g/${values.groupId}/sessions/${values.sessionId}`);
    return { ok: true, data: started };
  });
}

export async function completeRoundAction(
  input: unknown,
): Promise<ActionResult<RoundRecord>> {
  return runAction(input, {
    schema: completeRoundSchema,
    invalid: { message: "Invalid complete round parameters", fieldErrors: true },
    fallback: "Failed to complete round",
  }, async (values) => {
    await requireSessionOrganizer(values.groupId, values.sessionId, values.roundId);
    const service = getActionSessionService();
    const completed = await service.completeRound(values.roundId);
    revalidatePath(`/g/${values.groupId}/sessions/${values.sessionId}`);
    return { ok: true, data: completed };
  });
}

export async function saveAndStartNextRoundAction(
  input: unknown,
): Promise<ActionResult<{ completedRound: RoundRecord; startedRound: StartedRoundRecord }>> {
  return runAction(input, {
    schema: saveAndStartNextRoundSchema,
    invalid: { message: "Invalid save and start round parameters", fieldErrors: true },
    fallback: "Failed to advance to next round",
  }, async (values) => {
    await requireSessionOrganizer(values.groupId, values.sessionId, values.roundId);
    const service = getActionSessionService();
    let nextProposal: RoundProposal | undefined;
    if (values.manualCourts && values.manualSitting) {
      nextProposal = {
        courts: values.manualCourts.map((c) => ({
          courtNumber: c.courtNumber,
          team1: c.team1.length === 2 ? ([c.team1[0], c.team1[1]] as const) : ([c.team1[0]] as const),
          team2: c.team2.length === 2 ? ([c.team2[0], c.team2[1]] as const) : ([c.team2[0]] as const),
          matchType: c.team1.length + c.team2.length === 3 ? "team-vs-one" : c.team1.length === 2 ? "doubles" : "singles",
        })),
        sitting: values.manualSitting,
        seed: values.seed ?? Math.floor(Math.random() * 0xffff_ffff),
        score: 0,
        scoreBreakdown: {
          playingTime: 0,
          consecutiveSit: 0,
          partnerRepeat: 0,
          skillBalance: 0,
          opponentRepeat: 0,
          tieBreak: 0,
          total: 0,
        },
      };
    }
    const result = await service.saveAndStartNextRound({
      sessionId: values.sessionId,
      roundId: values.roundId,
      results: values.results.map((r) => ({
        matchId: r.matchId,
        team1Score: r.team1Score,
        team2Score: r.team2Score,
        matchVersion: r.matchVersion,
      })),
      nextProposal,
      seed: values.seed,
      expectedSessionVersion: values.sessionVersion,
      expectedRoundVersion: values.roundVersion,
    });
    revalidatePath(`/g/${values.groupId}/sessions/${values.sessionId}`);
    return { ok: true, data: result };
  });
}

export async function undoLatestRoundAction(
  input: unknown,
): Promise<ActionResult<RoundRecord>> {
  return runAction(input, {
    schema: undoLatestRoundSchema,
    invalid: { message: "Invalid undo round parameters", fieldErrors: true },
    fallback: "Failed to undo round",
  }, async (values) => {
    await requireSessionOrganizer(values.groupId, values.sessionId, values.roundId);
    const service = getActionSessionService();
    const undone = await service.undoLatestRound(values.sessionId);
    revalidatePath(`/g/${values.groupId}/sessions/${values.sessionId}`);
    return { ok: true, data: undone };
  });
}

export async function reshuffleRoundAction(
  input: unknown,
): Promise<ActionResult<RoundProposal>> {
  return runAction(input, {
    schema: reshuffleRoundSchema,
    invalid: { message: "Invalid reshuffle round parameters", fieldErrors: true },
    fallback: "Failed to reshuffle matchups",
  }, async (values) => {
    await requireSessionOrganizer(values.groupId, values.sessionId, values.roundId);
    const service = getActionSessionService();
    const proposal = await service.reshuffleRound(
      values.sessionId,
      values.seed,
      values.temperature,
    );
    revalidatePath(`/g/${values.groupId}/sessions/${values.sessionId}`);
    return { ok: true, data: proposal };
  });
}

export async function endSessionAction(
  input: unknown,
): Promise<ActionResult<SessionRecord>> {
  return runAction(input, {
    schema: endSessionSchema,
    invalid: { message: "Invalid end session parameters", fieldErrors: true },
    fallback: "Failed to end session",
  }, async (values) => {
    await requireSessionOrganizer(values.groupId, values.sessionId);
    const service = getActionSessionService();
    const ended = await service.endSession(values.sessionId);
    revalidatePath(`/g/${values.groupId}`);
    revalidatePath(`/g/${values.groupId}/sessions/${values.sessionId}`);
    revalidatePath("/players");
    revalidatePath("/players/groups");
    return { ok: true, data: ended };
  });
}

export async function recalculateGroupSynergiesAction(
  input: { groupId: string; sessionId?: string },
): Promise<ActionResult<{ success: boolean }>> {
  return guardAction({ fallback: "Failed to recalculate chemistry" }, async () => {
    await requireOrganizer(input.groupId);
    const service = getActionSessionService();
    await service.recalculateSynergies();
    revalidatePath(`/g/${input.groupId}`);
    if (input.sessionId) {
      revalidatePath(`/g/${input.groupId}/sessions/${input.sessionId}`);
    }
    return { ok: true, data: { success: true } };
  });
}


export async function updateSessionNameAction(
  input: unknown,
): Promise<{ ok: boolean; error?: string }> {
  return runAction(input, {
    schema: updateSessionNameSchema,
    invalid: { firstIssue: "Enter a valid session name." },
    fallback: "Unable to update session name.",
  }, async (data) => {
    await requireSessionOrganizer(data.groupId, data.sessionId);
    if (await getSessionAdminService().rename(data.groupId, data.sessionId, data.name)) {
      revalidatePath(`/g/${data.groupId}`);
      revalidatePath(`/g/${data.groupId}/sessions/${data.sessionId}`);
      revalidatePath("/players");
    }
    return { ok: true };
  });
}

export async function deleteSessionAction(
  input: unknown,
): Promise<ActionResult> {
  return runAction(input, {
    schema: deleteSessionSchema,
    invalid: { message: "Invalid session delete request.", fieldErrors: true },
    fallback: "Failed to delete session",
  }, async (values) => {
    await requireSessionOrganizer(values.groupId, values.sessionId);
    await getSessionAdminService().delete(values.groupId, values.sessionId);
    revalidatePath(`/g/${values.groupId}`);
    revalidatePath(`/g/${values.groupId}/sessions/${values.sessionId}`);
    revalidatePath("/players");
    revalidatePath("/players/groups");
    return { ok: true, data: undefined };
  });
}

export async function duplicateSessionAction(
  input: unknown,
): Promise<ActionResult<SessionRecord>> {
  return runAction(input, {
    schema: duplicateSessionSchema,
    invalid: { message: "Invalid session duplicate request.", fieldErrors: true },
    fallback: "Failed to duplicate session",
  }, async (values) => {
    await requireSessionOrganizer(values.groupId, values.sessionId);
    const session = await getSessionAdminService().duplicate(values.groupId, values.sessionId);
    revalidatePath(`/g/${values.groupId}`);
    revalidatePath(`/g/${values.groupId}/sessions/${session.id}`);
    revalidatePath("/players");
    revalidatePath("/players/groups");
    return { ok: true, data: session };
  });
}

export async function submitSessionPickupGameAction(
  input: unknown,
): Promise<ActionResult<{ match: MatchRecord; matchPlayers: readonly MatchPlayerRecord[] }>> {
  return runAction(input, {
    schema: submitSessionPickupGameSchema,
    invalid: (error) => {
      const errorMap = error.flatten().fieldErrors;
      const msg =
        errorMap.team2Score?.[0] ??
        errorMap.team1Score?.[0] ??
        errorMap.team2PlayerIds?.[0] ??
        error.issues[0]?.message ??
        "Invalid pickup game submission.";
      return { ok: false, error: msg, fieldErrors: errorMap };
    },
    fallback: "Failed to record pickup game.",
  }, async (data) => {
    const saved = await getSessionAdminService().recordPickupGame(await getGroupAccess(data.groupId), data.sessionId, data);
    revalidatePath(`/g/${data.groupId}`);
    revalidatePath(`/g/${data.groupId}/sessions/${data.sessionId}`);
    return { ok: true, data: saved };
  });
}

/**
 * Lightweight poll target for viewers of a live session. Returns only an opaque
 * fingerprint, so watching devices can tell when to refresh without downloading
 * the whole session on every tick.
 */
export async function getSessionLiveStampAction(input: unknown): Promise<ActionResult<{ stamp: string }>> {
  return runAction(input, {
    schema: sessionLiveStampSchema,
    invalid: "Invalid parameters",
    fallback: "Unable to check for session updates.",
    hideErrorDetails: true,
  }, async (data) => {
    const repository = getActionRepository();
    const [session, startedRounds, canView] = await Promise.all([
      repository.getSession(data.sessionId),
      repository.listLiveStampRounds(data.sessionId),
      canViewGroupSession(data.groupId),
    ]);
    if (!session || session.groupId !== data.groupId || !canView) {
      return { ok: false, error: "Session not found." };
    }
    return { ok: true, data: { stamp: buildSessionLiveStamp(session, startedRounds) } };
  });
}

/**
 * A player marking themselves as leaving after the current round, or staying
 * after all. Works for account members and for guests on the device they joined
 * from; the player id is never taken from the client.
 */
export async function setMyAttendanceAction(input: unknown): Promise<ActionResult<{ leftRound: number | null }>> {
  return runAction(input, {
    schema: setMyAttendanceSchema,
    invalid: "Invalid attendance request",
    fallback: "Couldn't update your attendance. Please try again.",
    hideErrorDetails: true,
    onError: domainRefusal,
  }, async (data) => {
    const updated = await getSessionAdminService().setMyAttendance(await getGroupAccess(data.groupId), data.sessionId, data.present);
    revalidatePath(`/g/${data.groupId}/sessions/${data.sessionId}`);
    return { ok: true, data: { leftRound: updated.leftRound } };
  });
}
