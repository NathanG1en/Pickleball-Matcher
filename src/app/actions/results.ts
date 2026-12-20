"use server";

import { runAction } from "@/app/actions/action-result";
import { publicErrorMessage } from "@/lib/errors/public-error";
import { revalidatePath } from "next/cache";
import {
  getActionRepository,
  getActionSessionService,
  requireOrganizer,
} from "@/app/actions/action-context";
import type { ActionResult } from "@/app/actions/auth";
import type { MatchRecord } from "@/lib/domain/types";
import {
  cancelMatchSchema,
  recordMultipleResultsMutationSchema,
  recordResultMutationSchema,
} from "@/lib/validation/results";


export async function recordResultAction(
  input: unknown,
): Promise<ActionResult<MatchRecord>> {
  const parsed = recordResultMutationSchema.safeParse(input);
  if (!parsed.success) {
    const errorMap = parsed.error.flatten().fieldErrors;
    const tieMessage = errorMap.team2Score?.[0] ?? errorMap.team1Score?.[0];
    return {
      ok: false,
      error: tieMessage ?? "Please enter valid scores for both teams (ties not allowed).",
      fieldErrors: errorMap,
    };
  }

  try {
    await requireOrganizer(parsed.data.groupId);
    const service = getActionSessionService();
    const match = await service.recordResult({
      matchId: parsed.data.matchId,
      team1Score: parsed.data.team1Score,
      team2Score: parsed.data.team2Score,
      matchVersion: parsed.data.matchVersion,
    });
    const sessionId =
      parsed.data.sessionId ??
      (await getActionRepository().getRound(match.roundId))?.sessionId;
    revalidatePath(`/g/${parsed.data.groupId}`);
    if (sessionId) {
      revalidatePath(`/g/${parsed.data.groupId}/sessions/${sessionId}`);
    }
    return { ok: true, data: match };
  } catch (err) {
    return {
      ok: false,
      error: publicErrorMessage(err, "Failed to record match result"),
    };
  }
}

export async function cancelMatchAction(
  input: unknown,
): Promise<ActionResult<MatchRecord>> {
  return runAction(input, {
    schema: cancelMatchSchema,
    invalid: { message: "Invalid match cancellation request", fieldErrors: true },
    fallback: "Failed to cancel match",
  }, async (values) => {
    await requireOrganizer(values.groupId);
    const service = getActionSessionService();
    const match = await service.cancelMatch(values.matchId);
    const sessionId =
      values.sessionId ??
      (await getActionRepository().getRound(match.roundId))?.sessionId;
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

