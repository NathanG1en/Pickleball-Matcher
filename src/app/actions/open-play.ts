"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { defaultDependencies, getActionRepository } from "@/app/actions/action-context";
import { runAction, type ActionResult } from "@/app/actions/action-result";
import { getGroupAccess } from "@/app/actions/group-access";
import type {
  PlayerRecord,
  SessionGameRecord,
  SessionRecord,
} from "@/lib/domain/types";
import { OpenPlayService } from "@/lib/domain/open-play-service";
import { normalizeInitialRating } from "@/lib/domain/rating-display";

// Every change below is one transactional use case in lib/domain/open-play-service.ts (#225);
// these actions parse input, identify the caller and refresh the pages that show the result.
// The service throws DomainError for a refusal and runAction answers with its message (#289).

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
    const session = await openPlayService().start(await getGroupAccess(data.groupId), data);
    revalidatePath(`/g/${data.groupId}`);
    return { ok: true, data: session };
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
    const session = await openPlayService().join(await getGroupAccess(data.groupId), data);
    revalidatePath(`/g/${data.groupId}`);
    revalidatePath(`/g/${data.groupId}/sessions/${session.id}`);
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
    const session = await openPlayService().addPlayer(await getGroupAccess(data.groupId), data);
    revalidatePath(`/g/${data.groupId}/sessions/${session.id}`);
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
    const { session, guest } = await openPlayService().addGuest(await getGroupAccess(data.groupId), {
      groupId: data.groupId,
      sessionId: data.sessionId,
      guest: {
        id: `p_${randomUUID().slice(0, 10)}`,
        groupId: data.groupId,
        name: data.guestName,
        gender: data.gender,
        active: true,
      },
      initialRating,
    });
    revalidatePath(`/g/${data.groupId}`);
    revalidatePath(`/g/${data.groupId}/sessions/${session.id}`);
    return { ok: true, data: guest };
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
    const session = await openPlayService().removePlayer(await getGroupAccess(data.groupId), data);
    revalidatePath(`/g/${data.groupId}/sessions/${session.id}`);
    return { ok: true, data: undefined };
  });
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
): Promise<ActionResult<SessionGameRecord>> {
  return runAction(input, {
    schema: submitOpenPlayGameSchema,
    invalid: { firstIssue: "Invalid game submission." },
    fallback: "Failed to submit game score",
  }, async (data) => {
    const { session, match } = await openPlayService().submitGame(await getGroupAccess(data.groupId), data);
    revalidateGamePages(data.groupId, session);
    return { ok: true, data: match };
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
): Promise<ActionResult<SessionGameRecord>> {
  return runAction(input, {
    schema: updateOpenPlayGameSchema,
    invalid: { firstIssue: "Invalid game edit submission." },
    fallback: "Failed to update game",
  }, async (data) => {
    const { session, match } = await openPlayService().updateGame(await getGroupAccess(data.groupId), data);
    revalidateGamePages(data.groupId, session);
    return { ok: true, data: match };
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
    const { session, id } = await openPlayService().deleteGame(await getGroupAccess(data.groupId), data);
    revalidateSessionHistory(data.groupId, session.id);
    return { ok: true, data: { id } };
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
    const session = await openPlayService().changeDate(await getGroupAccess(data.groupId), data);
    revalidateSessionHistory(data.groupId, session.id);
    return { ok: true, data: session };
  });
}
