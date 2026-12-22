"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { defaultDependencies, getActionRepository } from "@/app/actions/action-context";
import { runAction, type ActionResult } from "@/app/actions/action-result";
import { getGroupAccess } from "@/app/actions/group-access";
import type {
  AttendanceRecord,
  MatchPlayerRecord,
  MatchRecord,
  PlayerRecord,
  SessionRecord,
  StartedRoundRecord,
} from "@/lib/domain/types";
import { OpenPlayService } from "@/lib/domain/open-play-service";
import { normalizeInitialRating } from "@/lib/domain/rating-display";
import { viewOpenPlaySession } from "@/lib/sessions/open-play-auto-close";

// Every change below is one transactional use case in lib/domain/open-play-service.ts (#225);
// these actions parse input, identify the caller and refresh the pages that show the result.

function openPlayService(): OpenPlayService {
  return new OpenPlayService(getActionRepository(), defaultDependencies);
}

const startOpenPlaySessionSchema = z.object({
  groupId: z.string().min(1),
  name: z.string().trim().max(100).optional(),
  startedAt: z.string().min(1).optional(),
});

export async function startOpenPlaySessionAction(
  input: unknown,
): Promise<ActionResult<SessionRecord>> {
  return runAction(input, {
    schema: startOpenPlaySessionSchema,
    invalid: "Invalid group identifier",
    fallback: "Failed to start open play session",
  }, async (data) => {
    const result = await openPlayService().start(await getGroupAccess(data.groupId), data);
    if (result.ok) revalidatePath(`/g/${data.groupId}`);
    return result;
  });
}

const joinOpenPlaySessionSchema = z.object({
  groupId: z.string().min(1),
  sessionId: z.string().min(1),
});

export async function joinOpenPlaySessionAction(
  input: unknown,
): Promise<ActionResult<void>> {
  return runAction(input, {
    schema: joinOpenPlaySessionSchema,
    invalid: "Invalid parameters",
    fallback: "Failed to join open play session",
  }, async (data) => {
    const result = await openPlayService().join(await getGroupAccess(data.groupId), data);
    if (!result.ok) return result;
    revalidatePath(`/g/${data.groupId}`);
    revalidatePath(`/g/${data.groupId}/sessions/${result.data.id}`);
    return { ok: true, data: undefined };
  });
}

const addOpenPlayPlayerSchema = z.object({
  groupId: z.string().min(1),
  sessionId: z.string().min(1),
  playerId: z.string().min(1),
});

export async function addOpenPlayPlayerAction(
  input: unknown,
): Promise<ActionResult<void>> {
  return runAction(input, {
    schema: addOpenPlayPlayerSchema,
    invalid: "Invalid parameters",
    fallback: "Failed to add player to session",
  }, async (data) => {
    const result = await openPlayService().addPlayer(await getGroupAccess(data.groupId), data);
    if (!result.ok) return result;
    revalidatePath(`/g/${data.groupId}/sessions/${result.data.id}`);
    return { ok: true, data: undefined };
  });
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
  return runAction(input, {
    schema: addOpenPlayGuestSchema,
    invalid: { firstIssue: "Invalid parameters" },
    fallback: "Failed to add guest to session",
  }, async (data) => {
    const initialRating = data.initialRating ?? 1000;
    const guest: PlayerRecord = {
      id: `p_${randomUUID().slice(0, 10)}`,
      groupId: data.groupId,
      name: data.guestName,
      gender: data.gender,
      initialRating,
      rating: initialRating,
      ratedGamesPlayed: 0,
      active: true,
    };
    const result = await openPlayService().addGuest(await getGroupAccess(data.groupId), {
      groupId: data.groupId,
      sessionId: data.sessionId,
      guest,
    });
    if (!result.ok) return result;
    revalidatePath(`/g/${data.groupId}`);
    revalidatePath(`/g/${data.groupId}/sessions/${result.data.session.id}`);
    return { ok: true, data: result.data.guest };
  });
}

const removeOpenPlayPlayerSchema = z.object({
  groupId: z.string().min(1),
  sessionId: z.string().min(1),
  playerId: z.string().min(1),
});

export async function removeOpenPlayPlayerAction(
  input: unknown,
): Promise<ActionResult<void>> {
  return runAction(input, {
    schema: removeOpenPlayPlayerSchema,
    invalid: "Invalid parameters",
    fallback: "Failed to remove player from session",
  }, async (data) => {
    const result = await openPlayService().removePlayer(await getGroupAccess(data.groupId), data);
    if (!result.ok) return result;
    revalidatePath(`/g/${data.groupId}/sessions/${result.data.id}`);
    return { ok: true, data: undefined };
  });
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
  return runAction(input, {
    schema: submitOpenPlayGameSchema,
    invalid: { firstIssue: "Invalid game submission." },
    fallback: "Failed to submit game score",
  }, async (data) => {
    const result = await openPlayService().submitGame(await getGroupAccess(data.groupId), data);
    if (!result.ok) return result;
    revalidateGamePages(data.groupId, result.data.session);
    return { ok: true, data: result.data.match };
  });
}

/** A game change shows on the group and session pages, and on profiles once the session ended. */
function revalidateGamePages(groupId: string, session: SessionRecord): void {
  revalidatePath(`/g/${groupId}`);
  revalidatePath(`/g/${groupId}/sessions/${session.id}`);
  if (session.status === "completed") {
    revalidatePath("/players");
    revalidatePath("/players/groups");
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
  return runAction(input, {
    schema: updateOpenPlayGameSchema,
    invalid: { firstIssue: "Invalid game edit submission." },
    fallback: "Failed to update game",
  }, async (data) => {
    const result = await openPlayService().updateGame(await getGroupAccess(data.groupId), data);
    if (!result.ok) return result;
    revalidateGamePages(data.groupId, result.data.session);
    return { ok: true, data: result.data.match };
  });
}

const endOpenPlaySessionSchema = z.object({
  groupId: z.string().min(1),
  sessionId: z.string().min(1),
});

export async function endOpenPlaySessionAction(
  input: unknown,
): Promise<ActionResult<SessionRecord>> {
  return runAction(input, {
    schema: endOpenPlaySessionSchema,
    invalid: "Invalid parameters",
    fallback: "Failed to end open play session",
  }, async (data) => {
    const updatedSession = await openPlayService().end(await getGroupAccess(data.groupId), data);
    revalidateSessionHistory(data.groupId, updatedSession.id);
    return { ok: true, data: updatedSession };
  });
}

/** Ending or re-dating a session changes the group page, the session and every profile in it. */
function revalidateSessionHistory(groupId: string, sessionId: string): void {
  revalidatePath(`/g/${groupId}`);
  revalidatePath(`/g/${groupId}/sessions/${sessionId}`);
  revalidatePath("/players");
  revalidatePath("/players/groups");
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
  return runAction(input, {
    schema: getPlayerLastOpenPlayGameSchema,
    invalid: "Invalid parameters",
    fallback: "Failed to find player's last game",
  }, async (data) => {
    const repository = getActionRepository();

    // 1. Check current session's started rounds first
    const startedRounds = await repository.listStartedRounds(data.sessionId);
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
      sm.matchPlayers.some((mp) => mp.playerId === data.playerId),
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
    const allSessions = await repository.listSessions(data.groupId);
    const prevSessions = allSessions
      .filter((s) => s.type === "open_play" && s.id !== data.sessionId)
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
        sm.matchPlayers.some((mp) => mp.playerId === data.playerId),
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
  });
}

const deleteOpenPlayGameSchema = z.object({
  groupId: z.string().min(1),
  sessionId: z.string().min(1),
  matchId: z.string().min(1),
});

export async function deleteOpenPlayGameAction(
  input: unknown,
): Promise<ActionResult<{ id: string }>> {
  return runAction(input, {
    schema: deleteOpenPlayGameSchema,
    invalid: "Invalid parameters",
    fallback: "Failed to delete game",
  }, async (data) => {
    const result = await openPlayService().deleteGame(await getGroupAccess(data.groupId), data);
    if (!result.ok) return result;
    revalidateSessionHistory(data.groupId, result.data.session.id);
    return { ok: true, data: { id: result.data.id } };
  });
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
  return runAction(input, {
    schema: syncOpenPlaySessionSchema,
    invalid: "Invalid parameters",
    fallback: "Failed to sync open play session",
  }, async (data) => {
    const repository = getActionRepository();
    const [session, players, attendance, startedRounds] = await Promise.all([
      repository.getSession(data.sessionId),
      repository.listPlayers(data.groupId, { includeInactive: false }),
      repository.listAttendance(data.sessionId),
      repository.listStartedRounds(data.sessionId),
    ]);
    if (!session || session.groupId !== data.groupId) {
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
  });
}

const updateOpenPlaySessionDateSchema = z.object({
  groupId: z.string().min(1),
  sessionId: z.string().min(1),
  startedAt: z.string().min(1),
});

export async function updateOpenPlaySessionDateAction(
  input: unknown,
): Promise<ActionResult<SessionRecord>> {
  return runAction(input, {
    schema: updateOpenPlaySessionDateSchema,
    invalid: "Invalid parameters",
    fallback: "Failed to update session date",
  }, async (data) => {
    const result = await openPlayService().changeDate(await getGroupAccess(data.groupId), data);
    if (!result.ok) return result;
    revalidateSessionHistory(data.groupId, result.data.id);
    return result;
  });
}
