"use server";

import { publicErrorMessage } from "@/lib/errors/public-error";
import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import {
  defaultDependencies,
  getActionRepository,
  getActionSessionService,
  getActiveOrganizerSession,
  getActivePlayerAccountId,
  requireOrganizer,
} from "@/app/actions/action-context";
import { getGuestPlayerIdForGroup } from "@/lib/auth/guest-session";
import { parseGroupOrganizerPermissions } from "@/lib/auth/group-permissions";
import type { ActionResult } from "@/app/actions/auth";
import type {
  AttendanceRecord,
  MatchPlayerRecord,
  MatchRecord,
  PlayerRecord,
  SessionRecord,
  StartedRoundRecord,
} from "@/lib/domain/types";
import { replayRatingsAndSynergies } from "@/lib/domain/synergy-replay";
import { normalizeInitialRating } from "@/lib/domain/rating-display";
import {
  autoCloseOpenPlaySessionIfInactive,
  loadOpenPlaySessionForWrite,
  viewOpenPlaySession,
} from "@/lib/sessions/open-play-auto-close";
import { canViewGroupSession } from "@/app/actions/session-access";

const BACKDATE_THRESHOLD_MS = 18 * 60 * 60 * 1000;

function isBackdatedOpenPlaySession(session: SessionRecord, now: Date): boolean {
  return now.getTime() - session.startedAt.getTime() > BACKDATE_THRESHOLD_MS;
}

async function canReviseCompletedOpenPlaySession(
  repository: ReturnType<typeof getActionRepository>,
  groupId: string,
): Promise<boolean> {
  const accountId = await getActivePlayerAccountId();
  const isOrganizer = accountId ? await repository.isGroupOrganizer(groupId, accountId) : false;
  const organizerSession = await getActiveOrganizerSession();
  const hasOrgSession = organizerSession?.groupId === groupId;
  if (isOrganizer || hasOrgSession) return true;
  if (!accountId) return false;

  const group = await repository.getGroup(groupId);
  if (!group) return false;
  if (group.ownerAccountId === accountId) return true;

  const perms = parseGroupOrganizerPermissions(group.organizerPermissions);
  if (!perms.members_revise_session) return false;

  const groupPlayers = await repository.listPlayers(groupId, { includeInactive: false });
  return groupPlayers.some((p) => p.accountId === accountId && p.active);
}

async function canStartOpenPlaySession(
  repository: ReturnType<typeof getActionRepository>,
  groupId: string,
): Promise<{ allowed: boolean; isOrganizer: boolean }> {
  const accountId = await getActivePlayerAccountId();
  const isOrganizer = accountId ? await repository.isGroupOrganizer(groupId, accountId) : false;
  const organizerSession = await getActiveOrganizerSession();
  const hasOrgSession = organizerSession?.groupId === groupId;
  if (isOrganizer || hasOrgSession) return { allowed: true, isOrganizer: true };
  if (!accountId) return { allowed: false, isOrganizer: false };

  const group = await repository.getGroup(groupId);
  if (!group) return { allowed: false, isOrganizer: false };
  if (group.ownerAccountId === accountId) return { allowed: true, isOrganizer: true };

  const perms = parseGroupOrganizerPermissions(group.organizerPermissions);
  if (!perms.members_start_open_play) return { allowed: false, isOrganizer: false };

  const groupPlayers = await repository.listPlayers(groupId, { includeInactive: false });
  const isActiveMember = groupPlayers.some((p) => p.accountId === accountId && p.active);
  return { allowed: isActiveMember, isOrganizer: false };
}

const startOpenPlaySessionSchema = z.object({
  groupId: z.string().min(1),
  name: z.string().trim().max(100).optional(),
  startedAt: z.string().min(1).optional(),
});

export async function startOpenPlaySessionAction(
  input: unknown,
): Promise<ActionResult<SessionRecord>> {
  const parsed = startOpenPlaySessionSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: "Invalid group identifier" };
  }

  try {
    const repository = getActionRepository();
    const startAccess = await canStartOpenPlaySession(repository, parsed.data.groupId);
    if (!startAccess.allowed) {
      return { ok: false, error: "Only group organizers can start an open play session." };
    }

    const now = defaultDependencies.now();
    let sessionStartedAt = now;
    if (parsed.data.startedAt) {
      if (!startAccess.isOrganizer) {
        return { ok: false, error: "Only organizers can backdate an open play session." };
      }
      const parsedDate = new Date(parsed.data.startedAt);
      if (Number.isNaN(parsedDate.getTime())) {
        return { ok: false, error: "Invalid session date." };
      }
      if (parsedDate.getTime() > now.getTime() + 60_000) {
        return { ok: false, error: "Session date cannot be in the future." };
      }
      sessionStartedAt = parsedDate;
    }

    // Check, auto-close and both inserts run in one transaction behind a per-group
    // lock (#225), so a failure can't leave a session without its round and two
    // concurrent starts can't both pass the active-session check.
    const session = await repository.transaction(async (transaction) => {
      await transaction.lockGroupSessionStart(parsed.data.groupId);
      const existingSessions = await transaction.listSessions(parsed.data.groupId);
      const activeSession = existingSessions.find((s) => s.status === "active");
      if (activeSession) {
        if (activeSession.type === "open_play") {
          const autoCloseResult = await autoCloseOpenPlaySessionIfInactive(
            transaction,
            activeSession,
            now,
          );
          if (!autoCloseResult.closed) {
            return null;
          }
        } else {
          return null;
        }
      }

      const callerAccountId = await getActivePlayerAccountId();
      const groupPlayers = await transaction.listPlayers(parsed.data.groupId, { includeInactive: false });
      const callerPlayer = callerAccountId
        ? groupPlayers.find((p) => p.accountId === callerAccountId)
        : null;

      const sessionId = defaultDependencies.nextId("session");

      const session: SessionRecord = {
        id: sessionId,
        groupId: parsed.data.groupId,
        name: parsed.data.name?.trim() ? parsed.data.name.trim() : null,
        courtCount: 1,
        courtPlayerCounts: [4],
        status: "active",
        currentRoundNumber: 1,
        startedAt: sessionStartedAt,
        endedAt: null,
        version: 1,
        type: "open_play",
      };

      const attendance: AttendanceRecord[] = callerPlayer
        ? [{ sessionId, playerId: callerPlayer.id, joinedRound: 1, leftRound: null, joinedAt: sessionStartedAt, leftAt: null }]
        : [];

      await transaction.insertSession(session, attendance);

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
          startedAt: sessionStartedAt,
          completedAt: null,
          version: 1,
        },
        matches: [],
        matchPlayers: [],
        sits: [],
      };
      await transaction.insertStartedRound(roundRecord);
      return session;
    });
    if (!session) {
      return { ok: false, error: "An active session is already in progress for this group." };
    }

    revalidatePath(`/g/${parsed.data.groupId}`);
    return { ok: true, data: session };
  } catch (err) {
    return {
      ok: false,
      error: publicErrorMessage(err, "Failed to start open play session"),
    };
  }
}

const joinOpenPlaySessionSchema = z.object({
  groupId: z.string().min(1),
  sessionId: z.string().min(1),
});

export async function joinOpenPlaySessionAction(
  input: unknown,
): Promise<ActionResult<void>> {
  const parsed = joinOpenPlaySessionSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: "Invalid parameters" };
  }

  try {
    const repository = getActionRepository();
    const [accountId, guestPlayerId] = await Promise.all([
      getActivePlayerAccountId(),
      getGuestPlayerIdForGroup(parsed.data.groupId),
    ]);

    const groupPlayers = await repository.listPlayers(parsed.data.groupId, { includeInactive: false });
    const player = accountId
      ? groupPlayers.find((p) => p.accountId === accountId)
      : (guestPlayerId ? groupPlayers.find((p) => p.id === guestPlayerId) : null);

    if (!player) {
      return { ok: false, error: "You must be a member of this group to join." };
    }

    const session = await loadOpenPlaySessionForWrite(repository, parsed.data.sessionId, defaultDependencies.now());
    if (!session || session.groupId !== parsed.data.groupId || session.status !== "active") {
      return { ok: false, error: "Active open play session not found." };
    }

    const now = defaultDependencies.now();
    const existingAttendance = await repository.listAttendance(session.id);
    const existingForPlayer = existingAttendance.find((a) => a.playerId === player.id);

    await repository.saveAttendance({
      sessionId: session.id,
      playerId: player.id,
      joinedRound: 1,
      leftRound: null,
      joinedAt: existingForPlayer?.joinedAt ?? (isBackdatedOpenPlaySession(session, now) ? session.startedAt : now),
      leftAt: null,
    });

    revalidatePath(`/g/${parsed.data.groupId}`);
    revalidatePath(`/g/${parsed.data.groupId}/sessions/${session.id}`);
    return { ok: true, data: undefined };
  } catch (err) {
    return {
      ok: false,
      error: publicErrorMessage(err, "Failed to join open play session"),
    };
  }
}

const addOpenPlayPlayerSchema = z.object({
  groupId: z.string().min(1),
  sessionId: z.string().min(1),
  playerId: z.string().min(1),
});

export async function addOpenPlayPlayerAction(
  input: unknown,
): Promise<ActionResult<void>> {
  const parsed = addOpenPlayPlayerSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: "Invalid parameters" };
  }

  try {
    const repository = getActionRepository();
    const session = await loadOpenPlaySessionForWrite(repository, parsed.data.sessionId, defaultDependencies.now());
    if (!session || session.groupId !== parsed.data.groupId) {
      return { ok: false, error: "Open play session not found." };
    }
    const isCompleted = session.status === "completed";
    if (session.status !== "active" && !isCompleted) {
      return { ok: false, error: "Active open play session not found." };
    }

    // Only people who can open this session may change its attendance (#226). The
    // session page applies the same rule, so its controls never hit this.
    if (session.status === "active" && !(await canViewGroupSession(parsed.data.groupId))) {
      return { ok: false, error: "Open play session not found." };
    }

    if (isCompleted) {
      const allowed = await canReviseCompletedOpenPlaySession(repository, parsed.data.groupId);
      if (!allowed) {
        return { ok: false, error: "Only organizers can add players to an ended session." };
      }
    }

    const groupPlayers = await repository.listPlayers(parsed.data.groupId, { includeInactive: false });
    const player = groupPlayers.find((p) => p.id === parsed.data.playerId);
    if (!player) {
      return { ok: false, error: "Player not found in group." };
    }

    const now = defaultDependencies.now();
    const existingAttendance = await repository.listAttendance(session.id);
    const existingForPlayer = existingAttendance.find((a) => a.playerId === player.id);

    await repository.saveAttendance({
      sessionId: session.id,
      playerId: player.id,
      joinedRound: 1,
      leftRound: null,
      joinedAt: existingForPlayer?.joinedAt ?? (isBackdatedOpenPlaySession(session, now) ? session.startedAt : now),
      leftAt: null,
    });

    revalidatePath(`/g/${parsed.data.groupId}/sessions/${session.id}`);
    return { ok: true, data: undefined };
  } catch (err) {
    return {
      ok: false,
      error: publicErrorMessage(err, "Failed to add player to session"),
    };
  }
}

const addOpenPlayGuestSchema = z.object({
  groupId: z.string().min(1),
  sessionId: z.string().min(1),
  guestName: z.string().trim().min(1, "Guest name is required").max(80, "Guest name must be 80 characters or fewer"),
  gender: z.enum(["male", "female"]).default("male"),
  initialRating: z.coerce
    .number()
    .finite()
    .refine((val) => (val >= 2.0 && val <= 8.0) || (val >= 100 && val <= 3_000), {
      message: "Initial rating must be between 2.000 and 8.000.",
    })
    .default(3.5)
    .transform(normalizeInitialRating),
});

export async function addOpenPlayGuestAction(
  input: unknown,
): Promise<ActionResult<PlayerRecord>> {
  const parsed = addOpenPlayGuestSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid parameters" };
  }

  try {
    const repository = getActionRepository();
    const session = await loadOpenPlaySessionForWrite(repository, parsed.data.sessionId, defaultDependencies.now());
    if (!session || session.groupId !== parsed.data.groupId) {
      return { ok: false, error: "Open play session not found." };
    }
    const isCompleted = session.status === "completed";
    if (session.status !== "active" && !isCompleted) {
      return { ok: false, error: "Active open play session not found." };
    }

    // Only people who can open this session may change its attendance (#226). The
    // session page applies the same rule, so its controls never hit this.
    if (session.status === "active" && !(await canViewGroupSession(parsed.data.groupId))) {
      return { ok: false, error: "Open play session not found." };
    }

    if (isCompleted) {
      const allowed = await canReviseCompletedOpenPlaySession(repository, parsed.data.groupId);
      if (!allowed) {
        return { ok: false, error: "Only organizers can add guests to an ended session." };
      }
    }

    const playerId = `p_${randomUUID().slice(0, 10)}`;
    const initialRating = parsed.data.initialRating ?? 1000;
    const guestPlayer: PlayerRecord = {
      id: playerId,
      groupId: parsed.data.groupId,
      name: parsed.data.guestName,
      gender: parsed.data.gender,
      initialRating,
      rating: initialRating,
      ratedGamesPlayed: 0,
      active: true,
    };

    const now = defaultDependencies.now();
    await repository.createPlayer(guestPlayer);
    await repository.saveAttendance({
      sessionId: session.id,
      playerId: guestPlayer.id,
      joinedRound: 1,
      leftRound: null,
      joinedAt: isBackdatedOpenPlaySession(session, now) ? session.startedAt : now,
      leftAt: null,
    });

    revalidatePath(`/g/${parsed.data.groupId}`);
    revalidatePath(`/g/${parsed.data.groupId}/sessions/${session.id}`);
    return { ok: true, data: guestPlayer };
  } catch (err) {
    return {
      ok: false,
      error: publicErrorMessage(err, "Failed to add guest to session"),
    };
  }
}

const removeOpenPlayPlayerSchema = z.object({
  groupId: z.string().min(1),
  sessionId: z.string().min(1),
  playerId: z.string().min(1),
});

export async function removeOpenPlayPlayerAction(
  input: unknown,
): Promise<ActionResult<void>> {
  const parsed = removeOpenPlayPlayerSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: "Invalid parameters" };
  }

  try {
    const repository = getActionRepository();
    const session = await loadOpenPlaySessionForWrite(repository, parsed.data.sessionId, defaultDependencies.now());
    if (!session || session.groupId !== parsed.data.groupId || session.status !== "active") {
      return { ok: false, error: "Active open play session not found." };
    }
    // Only people who can open this session may change its attendance (#226). The
    // session page applies the same rule, so its controls never hit this.
    if (!(await canViewGroupSession(parsed.data.groupId))) {
      return { ok: false, error: "Open play session not found." };
    }

    const now = defaultDependencies.now();
    const existingAttendance = await repository.listAttendance(session.id);
    const existingForPlayer = existingAttendance.find((a) => a.playerId === parsed.data.playerId);

    await repository.saveAttendance({
      sessionId: session.id,
      playerId: parsed.data.playerId,
      joinedRound: 1,
      leftRound: 1,
      joinedAt: existingForPlayer?.joinedAt ?? session.startedAt,
      leftAt: now,
    });

    revalidatePath(`/g/${parsed.data.groupId}/sessions/${session.id}`);
    return { ok: true, data: undefined };
  } catch (err) {
    return {
      ok: false,
      error: publicErrorMessage(err, "Failed to remove player from session"),
    };
  }
}

function resolveOpenPlayMatchType(team1Count: number, team2Count: number): "doubles" | "singles" | "2v1" {
  if (team1Count === 2 && team2Count === 2) return "doubles";
  if (team1Count === 1 && team2Count === 1) return "singles";
  return "2v1";
}

const submitOpenPlayGameSchema = z
  .object({
    groupId: z.string().min(1),
    sessionId: z.string().min(1),
    team1PlayerIds: z.array(z.string().min(1)).min(1).max(2),
    team2PlayerIds: z.array(z.string().min(1)).min(1).max(2),
    team1Score: z.number().int().min(0, "Score cannot be negative"),
    team2Score: z.number().int().min(0, "Score cannot be negative"),
    courtNumber: z.number().int().min(1).optional(),
  })
  .refine((data) => data.team1Score !== data.team2Score, {
    message: "Scores cannot be tied. Enter two different scores.",
  })
  .refine(
    (data) => {
      const all = [...data.team1PlayerIds, ...data.team2PlayerIds];
      return new Set(all).size === all.length;
    },
    { message: "A player cannot be selected more than once in the same game." },
  );

export async function submitOpenPlayGameAction(
  input: unknown,
): Promise<ActionResult<MatchRecord>> {
  const parsed = submitOpenPlayGameSchema.safeParse(input);
  if (!parsed.success) {
    const msg = parsed.error.issues[0]?.message ?? "Invalid game submission.";
    return { ok: false, error: msg };
  }

  try {
    const repository = getActionRepository();
    const session = await loadOpenPlaySessionForWrite(repository, parsed.data.sessionId, defaultDependencies.now());
    if (!session || session.groupId !== parsed.data.groupId) {
      return { ok: false, error: "Open play session not found." };
    }
    const isCompleted = session.status === "completed";
    if (session.status !== "active" && !isCompleted) {
      return { ok: false, error: "Active open play session not found." };
    }

    if (isCompleted && !(await canReviseCompletedOpenPlaySession(repository, parsed.data.groupId))) {
      return { ok: false, error: "Only organizers can add games to an ended session." };
    }

    const [attendance, groupPlayers] = await Promise.all([
      repository.listAttendance(session.id),
      repository.listPlayers(parsed.data.groupId, { includeInactive: false }),
    ]);
    const activePlayerIds = new Set(groupPlayers.map((p) => p.id));
    const presentPlayerIds = new Set(
      attendance.filter((a) => a.leftRound === null && activePlayerIds.has(a.playerId)).map((a) => a.playerId),
    );

    const allGamePlayerIds = [...parsed.data.team1PlayerIds, ...parsed.data.team2PlayerIds];
    for (const pid of allGamePlayerIds) {
      if (!presentPlayerIds.has(pid)) {
        return {
          ok: false,
          error: "All players in a game must be currently checked in to the open play session.",
        };
      }
    }

    const saved = await repository.transaction(async repository => {
      await repository.lockSynergyState();
      const now = defaultDependencies.now();
      const useSessionAnchor = isCompleted || isBackdatedOpenPlaySession(session, now);
      const startedRounds = await repository.listStartedRounds(session.id);
      let targetRound = startedRounds[0]?.round;
      if (!targetRound) {
        const newRoundId = defaultDependencies.nextId("round");
        const roundTimestamp = useSessionAnchor ? session.startedAt : now;
        const newRound: StartedRoundRecord = {
          round: {
            id: newRoundId,
            sessionId: session.id,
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
            createdAt: roundTimestamp,
            startedAt: roundTimestamp,
            completedAt: null,
            version: 1,
          },
          matches: [],
          matchPlayers: [],
          sits: [],
        };
        await repository.insertStartedRound(newRound);
        targetRound = newRound.round;
      }

      const existingMatches = startedRounds.find((r) => r.round.id === targetRound.id)?.matches ?? [];
      const maxCourt = existingMatches.reduce((max, m) => Math.max(max, m.courtNumber), 0);
      const courtNumber = parsed.data.courtNumber ?? (maxCourt + 1);

      const matchCompletedAt = useSessionAnchor
        ? new Date(
            existingMatches.reduce(
              (max, m) => Math.max(max, m.completedAt?.getTime() ?? 0),
              session.startedAt.getTime(),
            ) + 60_000,
          )
        : now;

      const matchId = defaultDependencies.nextId("match");
      const match: MatchRecord = {
        id: matchId,
        roundId: targetRound.id,
        courtNumber,
        status: "completed",
        team1Score: parsed.data.team1Score,
        team2Score: parsed.data.team2Score,
        completedAt: matchCompletedAt,
        version: 1,
        rated: parsed.data.team1PlayerIds.length === 2 && parsed.data.team2PlayerIds.length === 2,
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

      await repository.insertMatch(match, matchPlayers);

      await replayRatingsAndSynergies(parsed.data.groupId, repository);
      return match;
    });

    revalidatePath(`/g/${parsed.data.groupId}`);
    revalidatePath(`/g/${parsed.data.groupId}/sessions/${session.id}`);
    if (isCompleted) {
      revalidatePath("/players");
      revalidatePath("/players/groups");
    }
    return { ok: true, data: saved };
  } catch (err) {
    return {
      ok: false,
      error: publicErrorMessage(err, "Failed to submit game score"),
    };
  }
}

const updateOpenPlayGameSchema = z
  .object({
    groupId: z.string().min(1),
    sessionId: z.string().min(1),
    matchId: z.string().min(1),
    team1PlayerIds: z.array(z.string().min(1)).min(1).max(2),
    team2PlayerIds: z.array(z.string().min(1)).min(1).max(2),
    team1Score: z.number().int().min(0, "Score cannot be negative"),
    team2Score: z.number().int().min(0, "Score cannot be negative"),
  })
  .refine((data) => data.team1Score !== data.team2Score, {
    message: "Scores cannot be tied. Enter two different scores.",
  })
  .refine(
    (data) => {
      const all = [...data.team1PlayerIds, ...data.team2PlayerIds];
      return new Set(all).size === all.length;
    },
    { message: "A player cannot be selected more than once in the same game." },
  );

export async function updateOpenPlayGameAction(
  input: unknown,
): Promise<ActionResult<MatchRecord>> {
  const parsed = updateOpenPlayGameSchema.safeParse(input);
  if (!parsed.success) {
    const msg = parsed.error.issues[0]?.message ?? "Invalid game edit submission.";
    return { ok: false, error: msg };
  }

  try {
    const repository = getActionRepository();
    const session = await loadOpenPlaySessionForWrite(repository, parsed.data.sessionId, defaultDependencies.now());
    if (!session || session.groupId !== parsed.data.groupId) {
      return { ok: false, error: "Open play session not found." };
    }
    const isCompleted = session.status === "completed";
    if (session.status !== "active" && !isCompleted) {
      return { ok: false, error: "Active open play session not found." };
    }

    const accountId = await getActivePlayerAccountId();
    const isOrganizer = accountId ? await repository.isGroupOrganizer(parsed.data.groupId, accountId) : false;
    const organizerSession = await getActiveOrganizerSession();
    const hasOrgSession = organizerSession?.groupId === parsed.data.groupId;
    const isOrganizerOrHost = isOrganizer || hasOrgSession;

    if (isCompleted) {
      if (!(await canReviseCompletedOpenPlaySession(repository, parsed.data.groupId))) {
        return { ok: false, error: "Only organizers can edit games in an ended session." };
      }
    } else {
      if (!isOrganizerOrHost) {
        const attendance = await repository.listAttendance(session.id);
        const groupPlayers = await repository.listPlayers(parsed.data.groupId, { includeInactive: false });
        const callerPlayer = accountId ? groupPlayers.find((p) => p.accountId === accountId) : null;
        const isCheckedIn = callerPlayer && attendance.some((a) => a.playerId === callerPlayer.id && a.leftRound === null);
        if (!isCheckedIn) {
          return { ok: false, error: "You must be an organizer or checked into this session to edit games." };
        }
      }
    }

    const match = await repository.getMatch(parsed.data.matchId);
    if (!match) {
      return { ok: false, error: "Match not found." };
    }

    const [attendance, groupPlayers, startedRounds] = await Promise.all([
      repository.listAttendance(session.id),
      repository.listPlayers(parsed.data.groupId, { includeInactive: false }),
      repository.listStartedRounds(session.id),
    ]);
    const activePlayerIds = new Set(groupPlayers.map((p) => p.id));
    const presentPlayerIds = new Set(
      attendance.filter((a) => a.leftRound === null && activePlayerIds.has(a.playerId)).map((a) => a.playerId),
    );

    const existingMatchPlayers = startedRounds
      .flatMap((sr) => sr.matchPlayers)
      .filter((mp) => mp.matchId === match.id)
      .map((mp) => mp.playerId);
    const existingMatchPlayerIds = new Set(existingMatchPlayers);

    const allGamePlayerIds = [...parsed.data.team1PlayerIds, ...parsed.data.team2PlayerIds];
    for (const pid of allGamePlayerIds) {
      if (!presentPlayerIds.has(pid) && !existingMatchPlayerIds.has(pid)) {
        return {
          ok: false,
          error: "All players in a game must be currently checked in to the open play session.",
        };
      }
    }

    const saved = await repository.transaction(async repository => {
      await repository.lockSynergyState();
      const updatedMatch: MatchRecord = {
        ...match,
        team1Score: parsed.data.team1Score,
        team2Score: parsed.data.team2Score,
        status: "completed",
        version: match.version + 1,
        completedAt: match.completedAt ?? defaultDependencies.now(),
        rated: parsed.data.team1PlayerIds.length === 2 && parsed.data.team2PlayerIds.length === 2,
      };
      await repository.updateMatch(updatedMatch);

      const matchPlayers: MatchPlayerRecord[] = [
        ...parsed.data.team1PlayerIds.map((playerId) => ({
          matchId: match.id,
          playerId,
          team: 1 as const,
          ratingBefore: null,
          ratingAfter: null,
        })),
        ...parsed.data.team2PlayerIds.map((playerId) => ({
          matchId: match.id,
          playerId,
          team: 2 as const,
          ratingBefore: null,
          ratingAfter: null,
        })),
      ];
      await repository.updateMatchPlayers(match.id, matchPlayers);

      await replayRatingsAndSynergies(parsed.data.groupId, repository);
      return updatedMatch;
    });

    revalidatePath(`/g/${parsed.data.groupId}`);
    revalidatePath(`/g/${parsed.data.groupId}/sessions/${session.id}`);
    if (isCompleted) {
      revalidatePath("/players");
      revalidatePath("/players/groups");
    }
    return { ok: true, data: saved };
  } catch (err) {
    return {
      ok: false,
      error: publicErrorMessage(err, "Failed to update game"),
    };
  }
}

const endOpenPlaySessionSchema = z.object({
  groupId: z.string().min(1),
  sessionId: z.string().min(1),
});

export async function endOpenPlaySessionAction(
  input: unknown,
): Promise<ActionResult<SessionRecord>> {
  const parsed = endOpenPlaySessionSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: "Invalid parameters" };
  }

  try {
    await requireOrganizer(parsed.data.groupId);
    const repository = getActionRepository();
    // A session already past the inactivity window ends at its last game, as before (#231).
    await loadOpenPlaySessionForWrite(repository, parsed.data.sessionId, defaultDependencies.now());
    const updatedSession = await repository.transaction(async transaction => {
      await transaction.lockSynergyState();
      const session = await transaction.getSession(parsed.data.sessionId);
      if (!session || session.groupId !== parsed.data.groupId) {
        throw new Error("Session not found.");
      }
      if (session.status === "completed") {
        return session;
      }

      const now = defaultDependencies.now();
      const startedRounds = await transaction.listStartedRounds(session.id);
      const endedAt = isBackdatedOpenPlaySession(session, now)
        ? new Date(
            Math.max(
              session.startedAt.getTime() + 60_000,
              startedRounds.reduce(
                (max, sr) =>
                  sr.matches.reduce(
                    (mMax, m) => Math.max(mMax, m.completedAt?.getTime() ?? 0),
                    max,
                  ),
                session.startedAt.getTime(),
              ),
            ),
          )
        : now;

      for (const sr of startedRounds) {
        if (sr.round.status === "started") {
          await transaction.updateRound({
            ...sr.round,
            status: "completed",
            completedAt: endedAt,
            version: sr.round.version + 1,
          });
        }
      }

      const updatedSession: SessionRecord = {
        ...session,
        status: "completed",
        endedAt,
        version: session.version + 1,
      };
      await transaction.updateSession(updatedSession);

      await replayRatingsAndSynergies(parsed.data.groupId, transaction);

      return updatedSession;
    });

    revalidatePath(`/g/${parsed.data.groupId}`);
    revalidatePath(`/g/${parsed.data.groupId}/sessions/${updatedSession.id}`);
    revalidatePath("/players");
    revalidatePath("/players/groups");
    return { ok: true, data: updatedSession };
  } catch (err) {
    return {
      ok: false,
      error: publicErrorMessage(err, "Failed to end open play session"),
    };
  }
}

const getPlayerLastOpenPlayGameSchema = z.object({
  groupId: z.string().min(1),
  sessionId: z.string().min(1),
  playerId: z.string().min(1),
});

export async function getPlayerLastOpenPlayGameAction(
  input: unknown,
): Promise<ActionResult<{
  matchType: "doubles" | "singles" | "2v1";
  team1PlayerIds: string[];
  team2PlayerIds: string[];
} | null>> {
  const parsed = getPlayerLastOpenPlayGameSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: "Invalid parameters" };
  }

  try {
    const repository = getActionRepository();

    // 1. Check current session's started rounds first
    const startedRounds = await repository.listStartedRounds(parsed.data.sessionId);
    const sessionMatches: { match: MatchRecord; matchPlayers: MatchPlayerRecord[] }[] = [];
    for (const sr of startedRounds) {
      for (const m of sr.matches) {
        if (m.status === "completed") {
          const mps = sr.matchPlayers.filter((mp) => mp.matchId === m.id);
          sessionMatches.push({ match: m, matchPlayers: mps });
        }
      }
    }

    sessionMatches.sort((a, b) => {
      const tA = a.match.completedAt?.getTime() ?? 0;
      const tB = b.match.completedAt?.getTime() ?? 0;
      return tB - tA;
    });

    const currentMatch = sessionMatches.find((sm) =>
      sm.matchPlayers.some((mp) => mp.playerId === parsed.data.playerId),
    );

    if (currentMatch) {
      const t1 = currentMatch.matchPlayers.filter((mp) => mp.team === 1).map((mp) => mp.playerId);
      const t2 = currentMatch.matchPlayers.filter((mp) => mp.team === 2).map((mp) => mp.playerId);
      return {
        ok: true,
        data: {
          matchType: resolveOpenPlayMatchType(t1.length, t2.length),
          team1PlayerIds: t1,
          team2PlayerIds: t2,
        },
      };
    }

    // 2. Check previous open play sessions for the group
    const allSessions = await repository.listSessions(parsed.data.groupId);
    const prevSessions = allSessions
      .filter((s) => s.type === "open_play" && s.id !== parsed.data.sessionId)
      .sort((a, b) => b.startedAt.getTime() - a.startedAt.getTime());

    for (const prevSession of prevSessions) {
      const prevRounds = await repository.listStartedRounds(prevSession.id);
      const prevMatches: { match: MatchRecord; matchPlayers: MatchPlayerRecord[] }[] = [];
      for (const sr of prevRounds) {
        for (const m of sr.matches) {
          if (m.status === "completed") {
            const mps = sr.matchPlayers.filter((mp) => mp.matchId === m.id);
            prevMatches.push({ match: m, matchPlayers: mps });
          }
        }
      }
      prevMatches.sort((a, b) => {
        const tA = a.match.completedAt?.getTime() ?? 0;
        const tB = b.match.completedAt?.getTime() ?? 0;
        return tB - tA;
      });
      const matchFound = prevMatches.find((sm) =>
        sm.matchPlayers.some((mp) => mp.playerId === parsed.data.playerId),
      );
      if (matchFound) {
        const t1 = matchFound.matchPlayers.filter((mp) => mp.team === 1).map((mp) => mp.playerId);
        const t2 = matchFound.matchPlayers.filter((mp) => mp.team === 2).map((mp) => mp.playerId);
        return {
          ok: true,
          data: {
            matchType: resolveOpenPlayMatchType(t1.length, t2.length),
            team1PlayerIds: t1,
            team2PlayerIds: t2,
          },
        };
      }
    }

    return { ok: true, data: null };
  } catch (err) {
    return {
      ok: false,
      error: publicErrorMessage(err, "Failed to find player's last game"),
    };
  }
}

const deleteOpenPlayGameSchema = z.object({
  groupId: z.string().min(1),
  sessionId: z.string().min(1),
  matchId: z.string().min(1),
});

export async function deleteOpenPlayGameAction(
  input: unknown,
): Promise<ActionResult<{ id: string }>> {
  const parsed = deleteOpenPlayGameSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: "Invalid parameters" };
  }

  try {
    const repository = getActionRepository();
    const session = await loadOpenPlaySessionForWrite(repository, parsed.data.sessionId, defaultDependencies.now());
    if (!session || session.groupId !== parsed.data.groupId) {
      return { ok: false, error: "Open play session not found." };
    }
    const isCompleted = session.status === "completed";
    if (session.status !== "active" && !isCompleted) {
      return { ok: false, error: "Active open play session not found." };
    }

    const accountId = await getActivePlayerAccountId();
    const isOrganizer = accountId ? await repository.isGroupOrganizer(parsed.data.groupId, accountId) : false;
    const organizerSession = await getActiveOrganizerSession();
    const hasOrgSession = organizerSession?.groupId === parsed.data.groupId;
    const isOrganizerOrHost = isOrganizer || hasOrgSession;

    if (isCompleted) {
      if (!(await canReviseCompletedOpenPlaySession(repository, parsed.data.groupId))) {
        return { ok: false, error: "Only organizers can delete games from an ended session." };
      }
    } else {
      if (!isOrganizerOrHost) {
        const attendance = await repository.listAttendance(session.id);
        const groupPlayers = await repository.listPlayers(parsed.data.groupId, { includeInactive: false });
        const callerPlayer = accountId ? groupPlayers.find((p) => p.accountId === accountId) : null;
        const isCheckedIn = callerPlayer && attendance.some((a) => a.playerId === callerPlayer.id && a.leftRound === null);
        if (!isCheckedIn) {
          return { ok: false, error: "You must be an organizer or checked into this session to delete games." };
        }
      }
    }

    const service = getActionSessionService();
    await service.deleteMatch(parsed.data.matchId);

    revalidatePath(`/g/${parsed.data.groupId}`);
    revalidatePath(`/g/${parsed.data.groupId}/sessions/${session.id}`);
    revalidatePath("/players");
    revalidatePath("/players/groups");
    return { ok: true, data: { id: parsed.data.matchId } };
  } catch (err) {
    return {
      ok: false,
      error: publicErrorMessage(err, "Failed to delete game"),
    };
  }
}

const syncOpenPlaySessionSchema = z.object({
  groupId: z.string().min(1),
  sessionId: z.string().min(1),
});

export async function syncOpenPlaySessionAction(
  input: unknown,
): Promise<ActionResult<{
  session: SessionRecord;
  players: readonly PlayerRecord[];
  attendance: readonly AttendanceRecord[];
  startedRounds: readonly StartedRoundRecord[];
}>> {
  const parsed = syncOpenPlaySessionSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: "Invalid parameters" };
  }

  try {
    const repository = getActionRepository();
    const [session, players, attendance, startedRounds] = await Promise.all([
      repository.getSession(parsed.data.sessionId),
      repository.listPlayers(parsed.data.groupId, { includeInactive: false }),
      repository.listAttendance(parsed.data.sessionId),
      repository.listStartedRounds(parsed.data.sessionId),
    ]);
    if (!session || session.groupId !== parsed.data.groupId) {
      return { ok: false, error: "Open play session not found." };
    }

    // Syncing never writes (#231): a session past the inactivity window is shown closed.
    const { session: effectiveSession, startedRounds: effectiveRounds } =
      viewOpenPlaySession(session, startedRounds, defaultDependencies.now());

    return {
      ok: true,
      data: {
        session: effectiveSession,
        players,
        attendance,
        startedRounds: effectiveRounds,
      },
    };
  } catch (err) {
    return {
      ok: false,
      error: publicErrorMessage(err, "Failed to sync open play session"),
    };
  }
}

const updateOpenPlaySessionDateSchema = z.object({
  groupId: z.string().min(1),
  sessionId: z.string().min(1),
  startedAt: z.string().min(1),
});

export async function updateOpenPlaySessionDateAction(
  input: unknown,
): Promise<ActionResult<SessionRecord>> {
  const parsed = updateOpenPlaySessionDateSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: "Invalid parameters" };
  }

  try {
    await requireOrganizer(parsed.data.groupId);
    const newStartedAt = new Date(parsed.data.startedAt);
    if (Number.isNaN(newStartedAt.getTime())) {
      return { ok: false, error: "Invalid session date." };
    }
    const now = defaultDependencies.now();
    if (newStartedAt.getTime() > now.getTime() + 60_000) {
      return { ok: false, error: "Session date cannot be in the future." };
    }

    const repository = getActionRepository();
    await loadOpenPlaySessionForWrite(repository, parsed.data.sessionId, defaultDependencies.now());
    const updatedSession = await repository.transaction(async (transaction) => {
      await transaction.lockSynergyState();
      const session = await transaction.getSession(parsed.data.sessionId);
      if (!session || session.groupId !== parsed.data.groupId) {
        throw new Error("Open play session not found.");
      }
      if (session.type !== "open_play") {
        throw new Error("Only Open Play sessions can be backdated here.");
      }

      const deltaMs = newStartedAt.getTime() - session.startedAt.getTime();
      if (deltaMs === 0) {
        return session;
      }

      const nextSession: SessionRecord = {
        ...session,
        startedAt: newStartedAt,
        endedAt: session.endedAt ? new Date(session.endedAt.getTime() + deltaMs) : null,
        version: session.version + 1,
      };
      await transaction.updateSession(nextSession);

      const startedRounds = await transaction.listStartedRounds(session.id);
      for (const sr of startedRounds) {
        await transaction.updateRound({
          ...sr.round,
          createdAt:
            session.status === "active"
              ? now
              : new Date(sr.round.createdAt.getTime() + deltaMs),
          startedAt: sr.round.startedAt ? new Date(sr.round.startedAt.getTime() + deltaMs) : newStartedAt,
          completedAt: sr.round.completedAt ? new Date(sr.round.completedAt.getTime() + deltaMs) : null,
          version: sr.round.version + 1,
        });
        if (sr.matches.length > 0) {
          const updatedMatches = sr.matches.map((m) => ({
            ...m,
            completedAt: m.completedAt ? new Date(m.completedAt.getTime() + deltaMs) : null,
            version: m.version + 1,
          }));
          await transaction.updateMatches(updatedMatches);
        }
      }

      await replayRatingsAndSynergies(parsed.data.groupId, transaction);
      return nextSession;
    });

    revalidatePath(`/g/${parsed.data.groupId}`);
    revalidatePath(`/g/${parsed.data.groupId}/sessions/${updatedSession.id}`);
    revalidatePath("/players");
    revalidatePath("/players/groups");
    return { ok: true, data: updatedSession };
  } catch (err) {
    return {
      ok: false,
      error: publicErrorMessage(err, "Failed to update session date"),
    };
  }
}

