"use server";

import { revalidatePath } from "next/cache";

import {
  getActivePlayerAccountId,
  getActiveGuestPlayerId,
  getTrainingService,
  requireOrganizer,
} from "@/app/actions/action-context";
import { runAction, type ActionResult } from "@/app/actions/action-result";
import type { TrainingResultRecord } from "@/lib/domain/types";
import type { TrainingActor, WeekOverride } from "@/lib/domain/training-service";
import {
  publishWeeklyPlanSchema,
  personalWeeklyPlanSchema,
  recordTrainingResultSchema,
  updateTrainingResultSchema,
  respondPartnerTrainingRequestSchema,
  deleteTrainingResultSchema,
  mutatePersonalPlanDrillSchema,
  updatePersonalPlanItemBenchmarkSchema,
  weekOverrideSchema,
  addDrillToGroupPlanSchema,
} from "@/lib/validation/training";

// The rules live in lib/domain/training-service.ts (#288); these actions parse input, identify
// the caller and refresh the pages that show the result. The service throws DomainError for a
// refusal and runAction / guardAction answer with its message (#289).

/** The signed-in account, or else this device's guest player in the group. */
async function trainingActor(groupId?: string | null): Promise<TrainingActor> {
  const accountId = await getActivePlayerAccountId();
  const guestPlayerId = !accountId && groupId ? await getActiveGuestPlayerId(groupId) : null;
  return { accountId, guestPlayerId };
}

/** Whether the signed-in player organizes the group; any failure counts as no. */
async function organizes(groupId: string): Promise<boolean> {
  try {
    await requireOrganizer(groupId);
    return true;
  } catch {
    return false;
  }
}

function revalidateAttempt(challengeId: string, groupId: string | null | undefined, groupTraining: boolean): void {
  revalidatePath("/training");
  revalidatePath(`/training/drills/${challengeId}`);
  revalidatePath("/players");
  revalidatePath("/players/[username]", "page");
  if (groupId) {
    revalidatePath(`/g/${groupId}`);
    if (groupTraining) revalidatePath(`/g/${groupId}/training`);
  }
}

function revalidateGroupPlan(groupId: string): void {
  revalidatePath(`/g/${groupId}`);
  revalidatePath(`/g/${groupId}/training`);
  revalidatePath("/training");
}

export async function recordTrainingResultAction(
  input: unknown,
): Promise<
  ActionResult<{
    resultId: string;
    metricValue: number;
    isPersonalBest: boolean;
    pointsEarned: number;
    metTargetBenchmark: boolean;
  }>
> {
  return runAction(input, {
    schema: recordTrainingResultSchema,
    invalid: { firstIssue: "Invalid input parameters", fieldErrors: true },
    fallback: "Unable to save this result.",
  }, async (data) => {
    const recorded = await getTrainingService().recordResult(await trainingActor(data.groupId), data);
    revalidateAttempt(data.challengeId, data.groupId, true);
    return { ok: true, data: { ...recorded } };
  });
}

export async function publishWeeklyPlanAction(
  input: unknown,
): Promise<ActionResult<{ planId: string }>> {
  return runAction(input, {
    schema: publishWeeklyPlanSchema,
    invalid: { firstIssue: "Invalid plan parameters", fieldErrors: true },
    fallback: "Unable to publish this training plan.",
  }, async (data) => {
    if (!(await organizes(data.groupId))) {
      return { ok: false, error: "You must be an organizer of this group to publish training plans." };
    }
    const planId = await getTrainingService().publishGroupPlan(await getActivePlayerAccountId(), data);
    revalidateGroupPlan(data.groupId);
    return { ok: true, data: { planId } };
  });
}

export async function savePersonalWeeklyPlanAction(
  input: unknown,
): Promise<ActionResult<{ planId: string }>> {
  return runAction(input, {
    schema: personalWeeklyPlanSchema,
    invalid: { firstIssue: "Invalid plan parameters", fieldErrors: true },
    fallback: "Unable to save your training plan.",
  }, async (data) => {
    const planId = await getTrainingService().savePersonalPlan(await getActivePlayerAccountId(), data);
    revalidatePath("/training");
    return { ok: true, data: { planId } };
  });
}

/**
 * Deletes a recorded attempt (used for undo) and returns the player's
 * personal best for that drill after the deletion.
 */
export async function deleteTrainingResultAction(input: {
  readonly resultId: string;
  readonly challengeId: string;
  readonly groupId?: string | null;
}): Promise<ActionResult<{ personalBest: number | null }>> {
  return runAction(input, {
    schema: deleteTrainingResultSchema,
    invalid: { firstIssue: "Invalid result." },
    fallback: "Unable to undo this attempt.",
  }, async ({ resultId, challengeId, groupId }) => {
    const personalBest = await getTrainingService().deleteResult(await trainingActor(groupId), resultId, challengeId);
    revalidateAttempt(challengeId, groupId, false);
    return { ok: true, data: { personalBest } };
  });
}

export async function updateTrainingResultAction(
  input: unknown,
): Promise<ActionResult<{ result: TrainingResultRecord; personalBest: number | null }>> {
  return runAction(input, {
    schema: updateTrainingResultSchema,
    invalid: { firstIssue: "Invalid input parameters", fieldErrors: true },
    fallback: "Unable to update this attempt.",
  }, async (data) => {
    const updated = await getTrainingService().updateResult(await trainingActor(data.groupId), data);
    revalidateAttempt(data.challengeId, data.groupId, true);
    return { ok: true, data: updated };
  });
}

export async function respondPartnerTrainingRequestAction(
  input: unknown,
): Promise<ActionResult<{ participantId: string; decision: "accepted" | "rejected" }>> {
  return runAction(input, {
    schema: respondPartnerTrainingRequestSchema,
    invalid: { firstIssue: "Invalid request parameters" },
    fallback: "Unable to respond to this training request.",
  }, async (data) => {
    const { participantId, decision } = data;
    await getTrainingService().respondToPartnerRequest(await getActivePlayerAccountId(), participantId, decision);
    revalidatePath("/training");
    revalidatePath("/players");
    revalidatePath("/players/[username]", "page");
    return { ok: true, data: { participantId, decision } };
  });
}

export async function addDrillToPersonalPlanAction(
  challengeId: string,
  weekOverride?: WeekOverride,
): Promise<ActionResult<{ planId: string; alreadyPresent: boolean }>> {
  return runAction({ challengeId, weekOverride }, {
    schema: mutatePersonalPlanDrillSchema,
    invalid: { firstIssue: "Invalid drill parameters." },
    fallback: "Unable to add this drill to your training week.",
  }, async (data) => {
    const result = await getTrainingService().addDrillToPersonalPlan(await getActivePlayerAccountId(), data.challengeId, data.weekOverride);
    if (!result.alreadyPresent) revalidatePath("/training");
    return { ok: true, data: result };
  });
}

export async function removeDrillFromPersonalPlanAction(
  challengeId: string,
  weekOverride?: WeekOverride,
): Promise<ActionResult<{ planId: string; removed: boolean }>> {
  return runAction({ challengeId, weekOverride }, {
    schema: mutatePersonalPlanDrillSchema,
    invalid: { firstIssue: "Invalid drill parameters." },
    fallback: "Unable to remove this drill from your training week.",
  }, async (data) => {
    const result = await getTrainingService().removeDrillFromPersonalPlan(await getActivePlayerAccountId(), data.challengeId, data.weekOverride);
    if (result.removed) revalidatePath("/training");
    return { ok: true, data: result };
  });
}

export async function updatePersonalPlanItemBenchmarkAction(input: {
  readonly challengeId: string;
  readonly targetBenchmark: number | null;
  readonly year?: number;
  readonly weekNumber?: number;
}): Promise<ActionResult<{ planId: string }>> {
  return runAction(input, {
    schema: updatePersonalPlanItemBenchmarkSchema,
    invalid: { firstIssue: "Invalid drill target." },
    fallback: "Unable to update this drill target.",
  }, async (data) => {
    const accountId = await getActivePlayerAccountId();
    const planId = await getTrainingService().setPersonalPlanBenchmark(accountId, data);
    revalidatePath("/training");
    return { ok: true, data: { planId } };
  });
}

export async function copyPreviousPersonalWeekAction(
  weekOverride?: WeekOverride,
): Promise<ActionResult<{ planId: string; copiedCount: number }>> {
  return runAction(weekOverride, {
    schema: weekOverrideSchema,
    invalid: { firstIssue: "Invalid training week." },
    fallback: "Unable to copy your previous training week.",
  }, async (data) => {
    const result = await getTrainingService().copyPreviousPersonalWeek(
      await getActivePlayerAccountId(),
      data,
    );
    if (result.copiedCount > 0) revalidatePath("/training");
    return { ok: true, data: result };
  });
}

export async function addDrillToGroupPlanAction(
  groupId: string,
  challengeId: string,
): Promise<ActionResult<{ planId: string; alreadyPresent: boolean }>> {
  return runAction({ groupId, challengeId }, {
    schema: addDrillToGroupPlanSchema,
    invalid: { firstIssue: "Invalid group plan parameters." },
    fallback: "Unable to add this drill to the group plan.",
  }, async (data) => {
    if (!(await organizes(data.groupId))) {
      return { ok: false, error: "You must be an organizer of this group to edit training plans." };
    }
    const result = await getTrainingService().addDrillToGroupPlan(await getActivePlayerAccountId(), data.groupId, data.challengeId);
    if (!result.alreadyPresent) revalidateGroupPlan(data.groupId);
    return { ok: true, data: result };
  });
}
