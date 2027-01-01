"use server";

import { runAction } from "@/app/actions/action-result";
import { revalidatePath } from "next/cache";
import {
  getActionRepository,
  getActionSessionService,
  requireOrganizer,
} from "@/app/actions/action-context";
import { canReviseCompletedSession, SESSION_REVISION_WINDOW_CLOSED_ERROR } from "@/app/actions/session-revision";
import type { ActionResult } from "@/app/actions/action-result";
import type { MatchRecord } from "@/lib/domain/types";
import {
  cancelMatchSchema,
  recordMultipleResultsMutationSchema,
  recordResultMutationSchema,
} from "@/lib/validation/results";


export async function recordResultAction(
  input: unknown,
): Promise<ActionResult<MatchRecord>> {
  return runAction(input, {
    schema: recordResultMutationSchema,
    invalid: (error) => {
      const errorMap = error.flatten().fieldErrors;
      const tieMessage = errorMap.team2Score?.[0] ?? errorMap.team1Score?.[0];
      return {
        ok: false,
        error: tieMessage ?? "Please enter valid scores for both teams (ties not allowed).",
        fieldErrors: errorMap,
      };
    },
    fallback: "Failed to record match result",
  }, async (data) => {
    const repository = getActionRepository();
    const matchRecord = await repository.getMatch(data.matchId);
    const roundRecord = matchRecord ? await repository.getRound(matchRecord.roundId) : null;
    const sessionRecord = roundRecord ? await repository.getSession(roundRecord.sessionId) : null;
    if (sessionRecord && sessionRecord.groupId === data.groupId && sessionRecord.status === "completed") {
      const revision = await canReviseCompletedSession(data.groupId, sessionRecord);
      if (!revision.allowed) {
        return {
          ok: false,
          error: revision.reason === "window_closed"
            ? SESSION_REVISION_WINDOW_CLOSED_ERROR
            : "Only organizers can edit match results.",
        };
      }
    } else {
      await requireOrganizer(data.groupId);
    }
    const service = getActionSessionService();
    const match = await service.recordResult({
      matchId: data.matchId,
      team1Score: data.team1Score,
      team2Score: data.team2Score,
      matchVersion: data.matchVersion,
    }, { groupId: data.groupId });
    const sessionId =
      data.sessionId ??
      (await repository.getRound(match.roundId))?.sessionId;
    revalidatePath(`/g/${data.groupId}`);
    if (sessionId) {
      revalidatePath(`/g/${data.groupId}/sessions/${sessionId}`);
    }
    return { ok: true, data: match };
  });
}

export async function cancelMatchAction(
  input: unknown,
): Promise<ActionResult<MatchRecord>> {
  return runAction(input, {
    schema: cancelMatchSchema,
    invalid: { message: "Invalid match cancellation request", fieldErrors: true },
    fallback: "Failed to cancel match",
  }, async (values) => {
    const repository = getActionRepository();
    const matchRecord = await repository.getMatch(values.matchId);
    const roundRecord = matchRecord ? await repository.getRound(matchRecord.roundId) : null;
    const sessionRecord = roundRecord ? await repository.getSession(roundRecord.sessionId) : null;
    if (sessionRecord && sessionRecord.groupId === values.groupId && sessionRecord.status === "completed") {
      const revision = await canReviseCompletedSession(values.groupId, sessionRecord);
      if (!revision.allowed) {
        return {
          ok: false,
          error: revision.reason === "window_closed"
            ? SESSION_REVISION_WINDOW_CLOSED_ERROR
            : "Only organizers can cancel matches.",
        };
      }
    } else {
      await requireOrganizer(values.groupId);
    }
    const service = getActionSessionService();
    const match = await service.cancelMatch(values.matchId, { groupId: values.groupId });
    const sessionId =
      values.sessionId ??
      (await repository.getRound(match.roundId))?.sessionId;
    revalidatePath(`/g/${values.groupId}`);
    if (sessionId) {
      revalidatePath(`/g/${values.groupId}/sessions/${sessionId}`);
    }
    return { ok: true, data: match };
  });
}

export async function recordMultipleResultsAction(
  input: unknown,
): Promise<ActionResult<MatchRecord[]>> {
  return runAction(input, {
    schema: recordMultipleResultsMutationSchema,
    invalid: { message: "Please enter valid scores for all matches (ties not allowed).", fieldErrors: true },
    fallback: "Failed to record match results",
  }, async (values) => {
    await requireOrganizer(values.groupId);
    const service = getActionSessionService();
    const matches = await service.recordMultipleResults(
      values.results.map((r) => ({
        matchId: r.matchId,
        team1Score: r.team1Score,
        team2Score: r.team2Score,
        matchVersion: r.matchVersion,
      })),
      { groupId: values.groupId, sessionId: values.sessionId },
    );
    const sessionId = values.sessionId;
    revalidatePath(`/g/${values.groupId}`);
    if (sessionId) {
      revalidatePath(`/g/${values.groupId}/sessions/${sessionId}`);
    }
    return { ok: true, data: matches };
  });
}

