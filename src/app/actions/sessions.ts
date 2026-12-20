"use server";

import { runAction } from "@/app/actions/action-result";
import { publicErrorMessage } from "@/lib/errors/public-error";
import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import {
  defaultDependencies,
  getActionRepository,
  getActionSessionService,
  getActiveGuestPlayerId,
  getActiveOrganizerSession,
  getActivePlayerAccountId,
  requireOrganizer,
} from "@/app/actions/action-context";
import type { ActionResult } from "@/app/actions/auth";
import { canViewGroupSession } from "@/app/actions/session-access";
import type {
  AttendanceRecord,
  MatchPlayerRecord,
  MatchRecord,
  PlayerRecord,
  RoundProposal,
  RoundRecord,
  SessionRecord,
  StartedRoundRecord,
} from "@/lib/domain/types";
import { replayRatingsAndSynergies, replaySynergies } from "@/lib/domain/synergy-replay";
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
import { autoCloseOpenPlaySessionIfInactive } from "@/lib/sessions/open-play-auto-close";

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
    const repository = getActionRepository();
    const existingSessions = await repository.listSessions(values.groupId);
    const activeOpenPlay = existingSessions.find(
      (s) => s.status === "active" && s.type === "open_play",
    );
    if (activeOpenPlay) {
      await autoCloseOpenPlaySessionIfInactive(
        repository,
        activeOpenPlay,
        defaultDependencies.now(),
      );
    }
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
    if (session.status !== "active") {
      return { ok: false, error: "Cannot add guest to an inactive session." };
    }

    const repository = getActionRepository();
    const playerId = `p_${randomUUID().slice(0, 10)}`;
    const guestPlayer: PlayerRecord = {
      id: playerId,
      groupId: values.groupId,
      name: values.guestName,
      gender: values.gender,
      initialRating: values.initialRating,
      rating: values.initialRating,
      ratedGamesPlayed: 0,
      active: true,
    };

    await repository.createPlayer(guestPlayer);
    await getActionSessionService().changeAttendance({
      sessionId: session.id,
      playerId: guestPlayer.id,
      present: true,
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
  try {
    await requireOrganizer(input.groupId);
    const service = getActionSessionService();
    await service.recalculateSynergies();
    revalidatePath(`/g/${input.groupId}`);
    if (input.sessionId) {
      revalidatePath(`/g/${input.groupId}/sessions/${input.sessionId}`);
    }
    return { ok: true, data: { success: true } };
  } catch (err) {
    return {
      ok: false,
      error: publicErrorMessage(err, "Failed to recalculate chemistry"),
    };
  }
}


export async function updateSessionNameAction(
  input: unknown,
): Promise<{ ok: boolean; error?: string }> {
  const parsed = updateSessionNameSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Enter a valid session name.",
    };
  }

  try {
    await requireSessionOrganizer(parsed.data.groupId, parsed.data.sessionId);
    const repository = getActionRepository();
    const session = await repository.getSession(parsed.data.sessionId);
    if (!session || session.groupId !== parsed.data.groupId) {
      return { ok: false, error: "Session not found." };
    }

    const trimmed = parsed.data.name.trim();
    if (trimmed === (session.name ?? "").trim()) {
      return { ok: true };
    }

    await repository.updateSessionName(session.id, trimmed);
    revalidatePath(`/g/${parsed.data.groupId}`);
    revalidatePath(`/g/${parsed.data.groupId}/sessions/${session.id}`);
    revalidatePath("/players");
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: publicErrorMessage(err, "Unable to update session name."),
    };
  }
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
    const repository = getActionRepository();
    const session = await repository.getSession(values.sessionId);
    if (!session || session.groupId !== values.groupId) {
      return { ok: false, error: "Session not found." };
    }

    await repository.transaction(async transaction => {
      await transaction.lockSynergyState();
      await transaction.deleteSession(session.id, session.groupId);
      await replayRatingsAndSynergies(session.groupId, transaction);
    });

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
    const repository = getActionRepository();
    const sourceSession = await repository.getSession(values.sessionId);
    if (!sourceSession || sourceSession.groupId !== values.groupId) {
      return { ok: false, error: "Session not found." };
    }

    const existingSessions = await repository.listSessions(values.groupId);
    const activeSession = existingSessions.find((s) => s.status === "active");
    if (activeSession) {
      return {
        ok: false,
        error: "An active session is already in progress for this group. Please complete or delete it first.",
      };
    }

    const sourceAttendance = await repository.listAttendance(sourceSession.id);
    const groupPlayers = await repository.listPlayers(values.groupId, { includeInactive: false });
    const activePlayerIds = new Set(groupPlayers.filter((p) => p.active).map((p) => p.id));

    // Duplicate players who were attending / checked in at the end of the session
    const attendedPlayerIds = sourceAttendance
      .filter((a) => a.leftRound === null && activePlayerIds.has(a.playerId))
      .map((a) => a.playerId);

    const now = defaultDependencies.now();

    const isOp = sourceSession.type === "open_play";
    const sessionId = defaultDependencies.nextId("session");

    if (isOp) {
      const session: SessionRecord = {
        id: sessionId,
        groupId: values.groupId,
        courtCount: sourceSession.courtCount || 1,
        courtPlayerCounts: sourceSession.courtPlayerCounts ?? [4],
        status: "active",
        currentRoundNumber: 1,
        startedAt: now,
        endedAt: null,
        version: 1,
        type: "open_play",
        name: null,
      };

      const attendance: AttendanceRecord[] = attendedPlayerIds.map((playerId) => ({
        sessionId,
        playerId,
        joinedRound: 1,
        leftRound: null,
      }));

      await repository.insertSession(session, attendance);

      const roundId = defaultDependencies.nextId("round");
      const roundRecord: StartedRoundRecord = {
        round: {
          id: roundId,
          sessionId,
          roundNumber: 1,
          status: "started",
          seed: defaultDependencies.nextSeed(),
          scoreBreakdown: {
            playingTime: 0,
            consecutiveSit: 0,
            partnerRepeat: 0,
            skillBalance: 0,
            opponentRepeat: 0,
            tieBreak: 0,
            total: 0,
          },
          createdAt: now,
          startedAt: now,
          completedAt: null,
          version: 1,
        },
        matches: [],
        matchPlayers: [],
        sits: [],
      };
      await repository.insertStartedRound(roundRecord);

      revalidatePath(`/g/${values.groupId}`);
      revalidatePath(`/g/${values.groupId}/sessions/${sessionId}`);
      revalidatePath("/players");
      revalidatePath("/players/groups");
      return { ok: true, data: session };
    } else {
      if (attendedPlayerIds.length < 2) {
        return {
          ok: false,
          error: "Cannot duplicate session: at least 2 attending players are required.",
        };
      }

      let courtCount = sourceSession.courtCount;
      let courtPlayerCounts = sourceSession.courtPlayerCounts ? [...sourceSession.courtPlayerCounts] : undefined;

      const capacity = courtPlayerCounts
        ? courtPlayerCounts.reduce((sum, c) => sum + c, 0)
        : courtCount * 4;

      if (capacity > attendedPlayerIds.length || (courtPlayerCounts && courtPlayerCounts.length !== courtCount)) {
        courtCount = Math.max(1, Math.min(sourceSession.courtCount, Math.floor(attendedPlayerIds.length / 2)));
        let remaining = attendedPlayerIds.length;
        const sizes: (2 | 3 | 4)[] = [];
        for (let i = 0; i < courtCount; i++) {
          const size = Math.min(4, Math.max(2, remaining)) as 2 | 3 | 4;
          remaining -= size;
          sizes.push(size);
        }
        courtPlayerCounts = sizes;
      }

      const session: SessionRecord = {
        id: sessionId,
        groupId: values.groupId,
        courtCount,
        courtPlayerCounts,
        status: "active",
        currentRoundNumber: 0,
        startedAt: now,
        endedAt: null,
        version: 1,
        type: "regular",
        name: null,
      };

      const attendance: AttendanceRecord[] = attendedPlayerIds.map((playerId) => ({
        sessionId,
        playerId,
        joinedRound: 1,
        leftRound: null,
      }));

      await repository.insertSession(session, attendance);

      revalidatePath(`/g/${values.groupId}`);
      revalidatePath(`/g/${values.groupId}/sessions/${sessionId}`);
      revalidatePath("/players");
      revalidatePath("/players/groups");
      return { ok: true, data: session };
    }
  });
}

export async function submitSessionPickupGameAction(
  input: unknown,
): Promise<ActionResult<{ match: MatchRecord; matchPlayers: readonly MatchPlayerRecord[] }>> {
  const parsed = submitSessionPickupGameSchema.safeParse(input);
  if (!parsed.success) {
    const errorMap = parsed.error.flatten().fieldErrors;
    const msg =
      errorMap.team2Score?.[0] ??
      errorMap.team1Score?.[0] ??
      errorMap.team2PlayerIds?.[0] ??
      parsed.error.issues[0]?.message ??
      "Invalid pickup game submission.";
    return { ok: false, error: msg, fieldErrors: errorMap };
  }

  try {
    const repository = getActionRepository();
    const session = await repository.getSession(parsed.data.sessionId);
    if (!session || session.groupId !== parsed.data.groupId) {
      return { ok: false, error: "Session not found." };
    }

    const isCompleted = session.status === "completed";
    const accountId = await getActivePlayerAccountId();
    const isOrganizer = accountId ? await repository.isGroupOrganizer(parsed.data.groupId, accountId) : false;
    const organizerSession = await getActiveOrganizerSession();
    const hasOrgSession = organizerSession?.groupId === parsed.data.groupId;
    const isOrganizerOrHost = isOrganizer || hasOrgSession;

    if (isCompleted && !isOrganizerOrHost) {
      return { ok: false, error: "Only organizers can add games to an ended session." };
    }

    const attendance = await repository.listAttendance(session.id);
    const presentPlayerIds = new Set(
      attendance.filter((a) => a.leftRound === null).map((a) => a.playerId),
    );

    const allGamePlayerIds = [...parsed.data.team1PlayerIds, ...parsed.data.team2PlayerIds];
    for (const pid of allGamePlayerIds) {
      if (!presentPlayerIds.has(pid)) {
        return {
          ok: false,
          error: "All players in a pickup game must be currently checked in to the session.",
        };
      }
    }

    const saved = await repository.transaction(async (repo) => {
      await repo.lockSynergyState();
      const startedRounds = await repo.listStartedRounds(session.id);

      // Prefer currently in-progress round, then latest round, or create initial round
      let targetRound = startedRounds.find((r) => r.round.status === "started")?.round;
      if (!targetRound) {
        targetRound = startedRounds.toSorted((a, b) => b.round.roundNumber - a.round.roundNumber)[0]?.round;
      }

      if (!targetRound) {
        const newRoundId = defaultDependencies.nextId("round");
        const newRound: StartedRoundRecord = {
          round: {
            id: newRoundId,
            sessionId: session.id,
            roundNumber: 1,
            status: "completed",
            seed: defaultDependencies.nextSeed(),
            scoreBreakdown: {
              playingTime: 0,
              consecutiveSit: 0,
              partnerRepeat: 0,
              skillBalance: 0,
              opponentRepeat: 0,
              tieBreak: 0,
              total: 0,
            },
            createdAt: defaultDependencies.now(),
            startedAt: defaultDependencies.now(),
            completedAt: defaultDependencies.now(),
            version: 1,
          },
          matches: [],
          matchPlayers: [],
          sits: [],
        };
        await repo.insertStartedRound(newRound);
        await repo.updateSession({
          ...session,
          currentRoundNumber: 1,
          version: session.version + 1,
        });
        targetRound = newRound.round;
      }

      const existingMatches = startedRounds.find((r) => r.round.id === targetRound.id)?.matches ?? [];
      const maxCourt = existingMatches.reduce((max, m) => Math.max(max, m.courtNumber), 0);
      const courtNumber = Math.max(maxCourt + 1, session.courtCount + 1);

      const matchId = defaultDependencies.nextId("match");
      const match: MatchRecord = {
        id: matchId,
        roundId: targetRound.id,
        courtNumber,
        status: "completed",
        team1Score: parsed.data.team1Score,
        team2Score: parsed.data.team2Score,
        completedAt: defaultDependencies.now(),
        version: 1,
        rated: parsed.data.rated,
      };

      const matchPlayers: MatchPlayerRecord[] = [
        ...parsed.data.team1PlayerIds.map((playerId) => ({
          matchId,
          playerId,
          team: 1 as const,
          ratingBefore: null,
          ratingAfter: null,
        })),
        ...parsed.data.team2PlayerIds.map((playerId) => ({
          matchId,
          playerId,
          team: 2 as const,
          ratingBefore: null,
          ratingAfter: null,
        })),
      ];

      await repo.insertMatch(match, matchPlayers);

      if (parsed.data.rated) {
        await replayRatingsAndSynergies(session.groupId, repo);
      } else {
        await replaySynergies(repo);
      }

      return { match, matchPlayers };
    });

    revalidatePath(`/g/${parsed.data.groupId}`);
    revalidatePath(`/g/${parsed.data.groupId}/sessions/${parsed.data.sessionId}`);
    return { ok: true, data: saved };
  } catch (err) {
    return {
      ok: false,
      error: publicErrorMessage(err, "Failed to record pickup game."),
    };
  }
}

/**
 * Lightweight poll target for viewers of a live session. Returns only an opaque
 * fingerprint, so watching devices can tell when to refresh without downloading
 * the whole session on every tick.
 */
export async function getSessionLiveStampAction(input: unknown): Promise<ActionResult<{ stamp: string }>> {
  const parsed = sessionLiveStampSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Invalid parameters" };
  try {
    const repository = getActionRepository();
    const [session, startedRounds, canView] = await Promise.all([
      repository.getSession(parsed.data.sessionId),
      repository.listLiveStampRounds(parsed.data.sessionId),
      canViewGroupSession(parsed.data.groupId),
    ]);
    if (!session || session.groupId !== parsed.data.groupId || !canView) {
      return { ok: false, error: "Session not found." };
    }
    return { ok: true, data: { stamp: buildSessionLiveStamp(session, startedRounds) } };
  } catch {
    return { ok: false, error: "Unable to check for session updates." };
  }
}

/**
 * A player marking themselves as leaving after the current round, or staying
 * after all. Works for account members and for guests on the device they joined
 * from; the player id is never taken from the client.
 */
export async function setMyAttendanceAction(input: unknown): Promise<ActionResult<{ leftRound: number | null }>> {
  const parsed = setMyAttendanceSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Invalid attendance request" };
  try {
    const repository = getActionRepository();
    const [session, accountId, guestId, players, attendance] = await Promise.all([
      repository.getSession(parsed.data.sessionId),
      getActivePlayerAccountId(),
      getActiveGuestPlayerId(parsed.data.groupId),
      repository.listPlayers(parsed.data.groupId),
      repository.listAttendance(parsed.data.sessionId),
    ]);
    if (!session || session.groupId !== parsed.data.groupId) return { ok: false, error: "Session not found." };
    if (session.status !== "active") return { ok: false, error: "This session has ended." };

    let playerId: string | null = null;
    if (accountId) {
      playerId = players.find((p) => p.accountId === accountId && p.active)?.id ?? null;
    } else if (guestId) {
      playerId = players.find((p) => p.id === guestId && p.active)?.id ?? null;
    }
    if (!playerId) return { ok: false, error: "You're not on this group's roster." };

    if (!attendance.some((record) => record.playerId === playerId)) {
      return { ok: false, error: "You're not checked in to this session. Ask the organizer to add you." };
    }
    const updated = await getActionSessionService().changeAttendance({
      sessionId: session.id,
      playerId,
      present: parsed.data.present,
    });
    revalidatePath(`/g/${parsed.data.groupId}/sessions/${parsed.data.sessionId}`);
    return { ok: true, data: { leftRound: updated.leftRound } };
  } catch (err) {
    console.error("setMyAttendanceAction failed", err);
    return { ok: false, error: "Couldn't update your attendance. Please try again." };
  }
}
