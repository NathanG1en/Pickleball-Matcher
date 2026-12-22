"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";

import {
  getActionRepository,
  getActivePlayerAccountId,
  getActiveGuestPlayerId,
  requireOrganizer,
} from "@/app/actions/action-context";
import { guardAction, runAction, type ActionResult } from "@/app/actions/action-result";
import type {
  GroupTrainingPlanItemRecord,
  GroupTrainingPlanRecord,
  PersonalTrainingPlanItemRecord,
  PersonalTrainingPlanRecord,
  TrainingResultParticipantRecord,
  TrainingResultRecord,
} from "@/lib/domain/types";
import {
  calculateAttemptPoints,
  calculateMetricValue,
  isBetterMetric,
  formatWeekOf,
  getWeekNumberFromDate,
} from "@/lib/domain/training-calculator";
import {
  publishWeeklyPlanSchema,
  personalWeeklyPlanSchema,
  recordTrainingResultSchema,
  updateTrainingResultSchema,
  respondPartnerTrainingRequestSchema,
} from "@/lib/validation/training";

function resolveRecordedAtFromPracticeDate(practiceDate?: string): Date {
  const now = new Date();
  if (!practiceDate) return now;
  const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  if (practiceDate === todayStr) return now;
  const [y, m, d] = practiceDate.split("-").map(Number);
  if (!y || !m || !d) return now;
  return new Date(y, m - 1, d, 12, 0, 0, 0);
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
    const {
      challengeId,
      groupId,
      planItemId,
      scorePrimary,
      scoreSecondary,
      partnerScorePrimary,
      partnerScoreSecondary,
      completed,
      notes,
      participantPlayerIds,
      practiceDate,
    } = data;

    const repo = getActionRepository();
    const accountId = await getActivePlayerAccountId();
    const guestPlayerId = groupId ? await getActiveGuestPlayerId(groupId) : null;

    if (!accountId && !guestPlayerId) {
      return {
        ok: false,
        error: "You must be signed in or registered as a guest to record challenge results.",
      };
    }

    const challenge = await repo.getChallengeTemplate(challengeId);
    if (!challenge) {
      return { ok: false, error: "Challenge not found." };
    }

    let loggedByPlayerId: string | null = null;
    if (groupId) {
      const players = await repo.listPlayers(groupId, { includeInactive: false });
      const matching = accountId
        ? players.find((p) => p.accountId === accountId)
        : (guestPlayerId ? players.find((p) => p.id === guestPlayerId) : null);
      if (matching) {
        loggedByPlayerId = matching.id;
      }
    }

    const recordedAt = resolveRecordedAtFromPracticeDate(practiceDate);

    const metricValue = calculateMetricValue(
      challenge.trackingFormat,
      scorePrimary,
      scoreSecondary,
    );

    const personalBests = await repo.getPlayerPersonalBests(
      accountId ?? undefined,
      loggedByPlayerId ?? undefined,
    );
    const currentBest = personalBests.get(challenge.id);
    const isPersonalBest =
      currentBest === undefined ||
      isBetterMetric(metricValue, currentBest, challenge.higherIsBetter);

    const { year, weekNumber } = getWeekNumberFromDate(recordedAt);
    let targetBenchmark = challenge.defaultTargetGoal ?? null;

    if (groupId) {
      const groupPlan = await repo.getWeeklyTrainingPlan(groupId, year, weekNumber);
      const item = groupPlan?.items.find((i) => i.challengeId === challenge.id);
      if (item?.targetBenchmark != null) {
        targetBenchmark = item.targetBenchmark;
      }
    } else if (accountId) {
      const personalPlan = await repo.getPersonalWeeklyTrainingPlan(accountId, year, weekNumber);
      const item = personalPlan?.items.find((i) => i.challengeId === challenge.id);
      if (item?.targetBenchmark != null) {
        targetBenchmark = item.targetBenchmark;
      }
    }

    const metTargetBenchmark = Boolean(
      targetBenchmark != null &&
        (challenge.higherIsBetter
          ? metricValue >= targetBenchmark
          : metricValue <= targetBenchmark),
    );

    const pointsEarned = calculateAttemptPoints({
      isPersonalBest,
      metTargetBenchmark,
      isFirstAttemptToday: true,
    });

    const resultId = `tr_${randomUUID().slice(0, 12)}`;
    const result: TrainingResultRecord = {
      id: resultId,
      accountId: accountId ?? null,
      groupId: groupId ?? null,
      planItemId: groupId && planItemId ? planItemId : null,
      challengeId: challenge.id,
      loggedByPlayerId,
      scorePrimary,
      scoreSecondary: scoreSecondary ?? null,
      metricValue,
      completed,
      notes: notes ?? null,
      recordedAt,
      version: 1,
    };

    const participants: TrainingResultParticipantRecord[] = [];
    participants.push({
      id: `trp_${randomUUID().slice(0, 12)}`,
      resultId,
      accountId: accountId ?? null,
      playerId: loggedByPlayerId,
      role: "primary",
      status: "accepted",
    });

    if (participantPlayerIds && participantPlayerIds.length > 0) {
      const candidatePlayers = groupId
        ? await repo.listPlayers(groupId, { includeInactive: false })
        : accountId
        ? (
            await Promise.all(
              (await repo.listAccountGroups(accountId)).map((g) =>
                repo.listPlayers(g.id, { includeInactive: false }),
              ),
            )
          ).flat()
        : [];

      const hasPartnerScore = partnerScorePrimary !== undefined && partnerScorePrimary !== null;
      const pPrimary = hasPartnerScore ? partnerScorePrimary : scorePrimary;
      const pSecondary = hasPartnerScore
        ? partnerScoreSecondary ?? (challenge.trackingFormat === "accuracy" ? scoreSecondary ?? null : null)
        : scoreSecondary ?? null;
      const pMetricValue = calculateMetricValue(challenge.trackingFormat, pPrimary, pSecondary);

      const seenPartnerKeys = new Set<string>();
      for (const pId of participantPlayerIds) {
        if (pId === loggedByPlayerId) continue;
        const p = candidatePlayers.find((pl) => pl.id === pId);
        if (!p) continue;
        if (accountId && p.accountId === accountId) continue;
        const dedupeKey = p.accountId ?? p.id;
        if (seenPartnerKeys.has(dedupeKey)) continue;
        seenPartnerKeys.add(dedupeKey);
        participants.push({
          id: `trp_${randomUUID().slice(0, 12)}`,
          resultId,
          accountId: p.accountId ?? null,
          playerId: p.id,
          role: "partner",
          status: p.accountId ? "pending" : "accepted",
          scorePrimary: pPrimary,
          scoreSecondary: pSecondary,
          metricValue: pMetricValue,
        });
      }
    }

    // The result and the drill it adds to the training week save together (#225), so
    // a failure never leaves a result that a retry would record a second time.
    await repo.transaction(async (transaction) => {
      await transaction.recordTrainingResult(result, participants);
      if (!groupId && accountId) {
        await ensureDrillInPersonalTrainingWeek(transaction, accountId, challenge, recordedAt);
      }
    });

    revalidatePath("/training");
    revalidatePath(`/training/drills/${challenge.id}`);
    revalidatePath("/players");
    revalidatePath("/players/[username]", "page");
    if (groupId) {
      revalidatePath(`/g/${groupId}`);
      revalidatePath(`/g/${groupId}/training`);
    }

    return {
      ok: true,
      data: {
        resultId,
        metricValue,
        isPersonalBest,
        pointsEarned,
        metTargetBenchmark,
      },
    };
  });
}

async function ensureDrillInPersonalTrainingWeek(
  repo: ReturnType<typeof getActionRepository>,
  accountId: string,
  challenge: { readonly id: string; readonly participantFormat: string; readonly defaultTargetGoal?: number | null },
  recordedAt: Date,
): Promise<void> {
  if (challenge.participantFormat === "group") return;
  const { year, weekNumber } = getWeekNumberFromDate(recordedAt);
  const existingPersonalPlan = await repo.getPersonalWeeklyTrainingPlan(accountId, year, weekNumber);
  if (existingPersonalPlan) {
    if (
      !existingPersonalPlan.items.some((i) => i.challengeId === challenge.id) &&
      existingPersonalPlan.items.length < 6
    ) {
      const newItem: PersonalTrainingPlanItemRecord = {
        id: `ptpi_${randomUUID().slice(0, 12)}`,
        planId: existingPersonalPlan.plan.id,
        challengeId: challenge.id,
        customGoalDescription: null,
        targetBenchmark: challenge.defaultTargetGoal ?? null,
        sortOrder: existingPersonalPlan.items.length,
      };
      await repo.savePersonalWeeklyTrainingPlan(existingPersonalPlan.plan, [
        ...existingPersonalPlan.items,
        newItem,
      ]);
    }
    return;
  }

  const planId = `ptp_${accountId}_${year}_w${weekNumber}`;
  const now = new Date();
  const newPlan: PersonalTrainingPlanRecord = {
    id: planId,
    accountId,
    year,
    weekNumber,
    title: `Week of ${formatWeekOf(year, weekNumber)} Training Week`,
    focusNotes: null,
    status: "active",
    createdAt: now,
    updatedAt: now,
  };
  const newItem: PersonalTrainingPlanItemRecord = {
    id: `ptpi_${randomUUID().slice(0, 12)}`,
    planId,
    challengeId: challenge.id,
    customGoalDescription: null,
    targetBenchmark: challenge.defaultTargetGoal ?? null,
    sortOrder: 0,
  };
  await repo.savePersonalWeeklyTrainingPlan(newPlan, [newItem]);
}

export async function publishWeeklyPlanAction(
  input: unknown,
): Promise<ActionResult<{ planId: string }>> {
  return runAction(input, {
    schema: publishWeeklyPlanSchema,
    invalid: { firstIssue: "Invalid plan parameters", fieldErrors: true },
    fallback: "Unable to publish this training plan.",
  }, async (data) => {
    const { groupId, year, weekNumber, title, focusNotes, challengeIds, customGoals, targetBenchmarks } = data;

    try {
      await requireOrganizer(groupId);
    } catch {
      return { ok: false, error: "You must be an organizer of this group to publish training plans." };
    }

    const repo = getActionRepository();
    const challenges = await Promise.all(
      challengeIds.map((cId) => repo.getChallengeTemplate(cId)),
    );
    if (challenges.some((c) => c && c.participantFormat === "individual")) {
      return { ok: false, error: "Individual drills cannot be added to a group plan." };
    }

    const accountId = await getActivePlayerAccountId();

    const planId = `tp_${groupId}_${year}_w${weekNumber}`;
    const now = new Date();

    const plan: GroupTrainingPlanRecord = {
      id: planId,
      groupId,
      year,
      weekNumber,
      title,
      focusNotes: focusNotes ?? null,
      status: "published",
      publishedAt: now,
      createdByAccountId: accountId ?? null,
      createdAt: now,
      updatedAt: now,
    };

    const items: GroupTrainingPlanItemRecord[] = challengeIds.map((cId, idx) => ({
      id: `tpi_${randomUUID().slice(0, 12)}`,
      planId,
      challengeId: cId,
      customGoalDescription: customGoals?.[cId] ?? null,
      targetBenchmark: targetBenchmarks?.[cId] ?? null,
      sortOrder: idx,
    }));

    await repo.createWeeklyTrainingPlan(plan, items);

    revalidatePath(`/g/${groupId}`);
    revalidatePath(`/g/${groupId}/training`);
    revalidatePath("/training");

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
    const accountId = await getActivePlayerAccountId();
    if (!accountId) {
      return { ok: false, error: "You must be signed in to create a personal training plan." };
    }

    const { year, weekNumber, title, focusNotes, challengeIds, customGoals, targetBenchmarks } = data;
    const repo = getActionRepository();

    const challenges = await Promise.all(
      challengeIds.map((cId) => repo.getChallengeTemplate(cId)),
    );
    if (challenges.some((c) => c && c.participantFormat === "group")) {
      return { ok: false, error: "Group drills cannot be added to an individual plan." };
    }

    const planId = `ptp_${accountId}_${year}_w${weekNumber}`;
    const now = new Date();

    const plan: PersonalTrainingPlanRecord = {
      id: planId,
      accountId,
      year,
      weekNumber,
      title,
      focusNotes: focusNotes ?? null,
      status: "active",
      createdAt: now,
      updatedAt: now,
    };

    const items: PersonalTrainingPlanItemRecord[] = challengeIds.map((cId, idx) => ({
      id: `ptpi_${randomUUID().slice(0, 12)}`,
      planId,
      challengeId: cId,
      customGoalDescription: customGoals?.[cId] ?? null,
      targetBenchmark: targetBenchmarks?.[cId] ?? null,
      sortOrder: idx,
    }));

    await repo.savePersonalWeeklyTrainingPlan(plan, items);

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
  return guardAction({ fallback: "Unable to undo this attempt." }, async () => {
    const { resultId, challengeId, groupId } = input ?? {};
    if (typeof resultId !== "string" || !resultId || typeof challengeId !== "string" || !challengeId) {
      return { ok: false, error: "Invalid result." };
    }

    const repo = getActionRepository();
    const accountId = await getActivePlayerAccountId();
    const guestPlayerId = !accountId && groupId ? await getActiveGuestPlayerId(groupId) : null;
    const actorId = accountId ?? guestPlayerId;

    if (!actorId) {
      return { ok: false, error: "You must be signed in to undo a result." };
    }

    const success = await repo.deleteTrainingResult(resultId, actorId);
    if (!success) {
      return { ok: false, error: "Couldn't undo this attempt. It may already be removed." };
    }

    const personalBests = await repo.getPlayerPersonalBests(
      accountId ?? undefined,
      guestPlayerId ?? undefined,
    );

    revalidatePath("/training");
    revalidatePath(`/training/drills/${challengeId}`);
    revalidatePath("/players");
    revalidatePath("/players/[username]", "page");
    if (groupId) {
      revalidatePath(`/g/${groupId}`);
    }
    return { ok: true, data: { personalBest: personalBests.get(challengeId) ?? null } };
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
    const { resultId, challengeId, groupId, scorePrimary, scoreSecondary, notes, practiceDate } = data;
    const repo = getActionRepository();
    const accountId = await getActivePlayerAccountId();
    const guestPlayerId = !accountId && groupId ? await getActiveGuestPlayerId(groupId) : null;
    const actorId = accountId ?? guestPlayerId;

    if (!actorId) {
      return { ok: false, error: "You must be signed in to edit a result." };
    }

    const challenge = await repo.getChallengeTemplate(challengeId);
    if (!challenge) {
      return { ok: false, error: "Drill not found." };
    }

    const metricValue = calculateMetricValue(challenge.trackingFormat, scorePrimary, scoreSecondary);
    const recordedAt = resolveRecordedAtFromPracticeDate(practiceDate);

    const updated = await repo.updateTrainingResult(resultId, actorId, {
      scorePrimary,
      scoreSecondary: scoreSecondary ?? null,
      metricValue,
      notes: notes ?? null,
      recordedAt,
    });

    if (!updated) {
      return { ok: false, error: "Couldn't update this attempt. It may have been removed." };
    }

    if (!groupId && accountId) {
      await ensureDrillInPersonalTrainingWeek(repo, accountId, challenge, recordedAt);
    }

    const personalBests = await repo.getPlayerPersonalBests(
      accountId ?? undefined,
      guestPlayerId ?? undefined,
    );

    revalidatePath("/training");
    revalidatePath(`/training/drills/${challengeId}`);
    revalidatePath("/players");
    revalidatePath("/players/[username]", "page");
    if (groupId) {
      revalidatePath(`/g/${groupId}`);
      revalidatePath(`/g/${groupId}/training`);
    }

    return {
      ok: true,
      data: {
        result: updated,
        personalBest: personalBests.get(challengeId) ?? null,
      },
    };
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
    const accountId = await getActivePlayerAccountId();
    if (!accountId) {
      return { ok: false, error: "You must be signed in to respond to training requests." };
    }

    const { participantId, decision } = data;
    const repo = getActionRepository();
    const updated = await repo.respondToPartnerTrainingRequest(participantId, accountId, decision);

    if (!updated) {
      return { ok: false, error: "Training request not found or already handled." };
    }

    revalidatePath("/training");
    revalidatePath("/players");
    revalidatePath("/players/[username]", "page");

    return { ok: true, data: { participantId, decision } };
  });
}

function resolveTargetWeek(weekOverride?: { readonly year?: number; readonly weekNumber?: number }): {
  year: number;
  weekNumber: number;
} {
  if (
    weekOverride?.year !== undefined &&
    weekOverride?.weekNumber !== undefined &&
    Number.isInteger(weekOverride.year) &&
    Number.isInteger(weekOverride.weekNumber) &&
    weekOverride.year >= 2020 &&
    weekOverride.year <= 2100 &&
    weekOverride.weekNumber >= 1 &&
    weekOverride.weekNumber <= 53
  ) {
    return { year: weekOverride.year, weekNumber: weekOverride.weekNumber };
  }
  return getWeekNumberFromDate();
}

export async function addDrillToPersonalPlanAction(
  challengeId: string,
  weekOverride?: { readonly year?: number; readonly weekNumber?: number },
): Promise<ActionResult<{ planId: string; alreadyPresent: boolean }>> {
  return guardAction({ fallback: "Unable to add this drill to your training week." }, async () => {
    const accountId = await getActivePlayerAccountId();
    if (!accountId) {
      return { ok: false, error: "You must be signed in to add drills to your training week." };
    }

    const repo = getActionRepository();
    const challenge = await repo.getChallengeTemplate(challengeId);
    if (!challenge) {
      return { ok: false, error: "Drill not found." };
    }

    if (challenge.participantFormat === "group") {
      return { ok: false, error: "Group drills cannot be added to an individual training week." };
    }

    const { year, weekNumber } = resolveTargetWeek(weekOverride);
    const existingPlan = await repo.getPersonalWeeklyTrainingPlan(accountId, year, weekNumber);

    if (existingPlan) {
      if (existingPlan.items.some((i) => i.challengeId === challengeId)) {
        return { ok: true, data: { planId: existingPlan.plan.id, alreadyPresent: true } };
      }
      if (existingPlan.items.length >= 6) {
        return { ok: false, error: "Your training week already has the maximum of 6 drills." };
      }

      const newItem: PersonalTrainingPlanItemRecord = {
        id: `ptpi_${randomUUID().slice(0, 12)}`,
        planId: existingPlan.plan.id,
        challengeId,
        customGoalDescription: null,
        targetBenchmark: challenge.defaultTargetGoal ?? null,
        sortOrder: existingPlan.items.length,
      };

      await repo.savePersonalWeeklyTrainingPlan(existingPlan.plan, [
        ...existingPlan.items,
        newItem,
      ]);
      revalidatePath("/training");
      return { ok: true, data: { planId: existingPlan.plan.id, alreadyPresent: false } };
    }

    // Create new plan for target week with this drill
    const planId = `ptp_${accountId}_${year}_w${weekNumber}`;
    const now = new Date();
    const plan: PersonalTrainingPlanRecord = {
      id: planId,
      accountId,
      year,
      weekNumber,
      title: `Week of ${formatWeekOf(year, weekNumber)} Training Week`,
      focusNotes: null,
      status: "active",
      createdAt: now,
      updatedAt: now,
    };

    const newItem: PersonalTrainingPlanItemRecord = {
      id: `ptpi_${randomUUID().slice(0, 12)}`,
      planId,
      challengeId,
      customGoalDescription: null,
      targetBenchmark: challenge.defaultTargetGoal ?? null,
      sortOrder: 0,
    };

    await repo.savePersonalWeeklyTrainingPlan(plan, [newItem]);
    revalidatePath("/training");
    return { ok: true, data: { planId, alreadyPresent: false } };
  });
}

export async function removeDrillFromPersonalPlanAction(
  challengeId: string,
  weekOverride?: { readonly year?: number; readonly weekNumber?: number },
): Promise<ActionResult<{ planId: string; removed: boolean }>> {
  return guardAction({ fallback: "Unable to remove this drill from your training week." }, async () => {
    const accountId = await getActivePlayerAccountId();
    if (!accountId) {
      return { ok: false, error: "You must be signed in to modify your training week." };
    }

    const repo = getActionRepository();
    const { year, weekNumber } = resolveTargetWeek(weekOverride);
    const existingPlan = await repo.getPersonalWeeklyTrainingPlan(accountId, year, weekNumber);

    if (!existingPlan || !existingPlan.items.some((i) => i.challengeId === challengeId)) {
      return { ok: true, data: { planId: existingPlan?.plan.id ?? "", removed: false } };
    }

    const remainingItems = existingPlan.items
      .filter((i) => i.challengeId !== challengeId)
      .map((item, idx) => ({
        ...item,
        sortOrder: idx,
      }));

    await repo.savePersonalWeeklyTrainingPlan(existingPlan.plan, remainingItems);
    revalidatePath("/training");
    return { ok: true, data: { planId: existingPlan.plan.id, removed: true } };
  });
}

export async function updatePersonalPlanItemBenchmarkAction(input: {
  readonly challengeId: string;
  readonly targetBenchmark: number | null;
  readonly year?: number;
  readonly weekNumber?: number;
}): Promise<ActionResult<{ planId: string }>> {
  return guardAction({ fallback: "Unable to update this drill target." }, async () => {
    const accountId = await getActivePlayerAccountId();
    if (!accountId) {
      return { ok: false, error: "You must be signed in to update drill targets." };
    }

    const { challengeId, targetBenchmark, year: overrideYear, weekNumber: overrideWeek } = input ?? {};
    if (!challengeId) {
      return { ok: false, error: "Challenge ID is required." };
    }

    if (
      targetBenchmark != null &&
      (typeof targetBenchmark !== "number" || !Number.isFinite(targetBenchmark) || targetBenchmark < 0)
    ) {
      return { ok: false, error: "Target benchmark must be a positive number." };
    }

    const repo = getActionRepository();
    const { year, weekNumber } = resolveTargetWeek({ year: overrideYear, weekNumber: overrideWeek });
    const existingPlan = await repo.getPersonalWeeklyTrainingPlan(accountId, year, weekNumber);

    if (existingPlan) {
      const itemIndex = existingPlan.items.findIndex((i) => i.challengeId === challengeId);
      if (itemIndex !== -1) {
        const updatedItems = existingPlan.items.map((item, idx) =>
          idx === itemIndex ? { ...item, targetBenchmark } : item,
        );
        await repo.savePersonalWeeklyTrainingPlan(existingPlan.plan, updatedItems);
        revalidatePath("/training");
        return { ok: true, data: { planId: existingPlan.plan.id } };
      }

      const challenge = await repo.getChallengeTemplate(challengeId);
      if (!challenge) {
        return { ok: false, error: "Drill not found." };
      }
      if (challenge.participantFormat === "group") {
        return { ok: false, error: "Group drills cannot be added to an individual training week." };
      }
      if (existingPlan.items.length >= 6) {
        return { ok: false, error: "Your training week already has the maximum of 6 drills." };
      }

      const newItem: PersonalTrainingPlanItemRecord = {
        id: `ptpi_${randomUUID().slice(0, 12)}`,
        planId: existingPlan.plan.id,
        challengeId,
        customGoalDescription: null,
        targetBenchmark,
        sortOrder: existingPlan.items.length,
      };
      await repo.savePersonalWeeklyTrainingPlan(existingPlan.plan, [
        ...existingPlan.items,
        newItem,
      ]);
      revalidatePath("/training");
      return { ok: true, data: { planId: existingPlan.plan.id } };
    }

    const challenge = await repo.getChallengeTemplate(challengeId);
    if (!challenge) {
      return { ok: false, error: "Drill not found." };
    }
    if (challenge.participantFormat === "group") {
      return { ok: false, error: "Group drills cannot be added to an individual training week." };
    }

    const planId = `ptp_${accountId}_${year}_w${weekNumber}`;
    const now = new Date();
    const newPlan: PersonalTrainingPlanRecord = {
      id: planId,
      accountId,
      year,
      weekNumber,
      title: `Week of ${formatWeekOf(year, weekNumber)} Training Week`,
      focusNotes: null,
      status: "active",
      createdAt: now,
      updatedAt: now,
    };
    const newItem: PersonalTrainingPlanItemRecord = {
      id: `ptpi_${randomUUID().slice(0, 12)}`,
      planId,
      challengeId,
      customGoalDescription: null,
      targetBenchmark,
      sortOrder: 0,
    };
    await repo.savePersonalWeeklyTrainingPlan(newPlan, [newItem]);
    revalidatePath("/training");
    return { ok: true, data: { planId } };
  });
}

export async function addDrillToGroupPlanAction(
  groupId: string,
  challengeId: string,
): Promise<ActionResult<{ planId: string; alreadyPresent: boolean }>> {
  return guardAction({ fallback: "Unable to add this drill to the group plan." }, async () => {
    try {
      await requireOrganizer(groupId);
    } catch {
      return { ok: false, error: "You must be an organizer of this group to edit training plans." };
    }

    const accountId = await getActivePlayerAccountId();
    const repo = getActionRepository();
    const challenge = await repo.getChallengeTemplate(challengeId);
    if (!challenge) {
      return { ok: false, error: "Drill not found." };
    }

    if (challenge.participantFormat === "individual") {
      return { ok: false, error: "Individual drills cannot be added to a group plan." };
    }

    const { year, weekNumber } = getWeekNumberFromDate();
    const existingPlan = await repo.getWeeklyTrainingPlan(groupId, year, weekNumber);

    if (existingPlan) {
      if (existingPlan.items.some((i) => i.challengeId === challengeId)) {
        return { ok: true, data: { planId: existingPlan.plan.id, alreadyPresent: true } };
      }
      if (existingPlan.items.length >= 6) {
        return { ok: false, error: "This group's weekly plan already has the maximum of 6 drills." };
      }

      const newItem: GroupTrainingPlanItemRecord = {
        id: `tpi_${randomUUID().slice(0, 12)}`,
        planId: existingPlan.plan.id,
        challengeId,
        customGoalDescription: null,
        targetBenchmark: challenge.defaultTargetGoal ?? null,
        sortOrder: existingPlan.items.length,
      };

      await repo.createWeeklyTrainingPlan(existingPlan.plan, [
        ...existingPlan.items,
        newItem,
      ]);
      revalidatePath(`/g/${groupId}`);
      revalidatePath(`/g/${groupId}/training`);
      revalidatePath("/training");
      return { ok: true, data: { planId: existingPlan.plan.id, alreadyPresent: false } };
    }

    // Create new group plan with this drill
    const planId = `tp_${groupId}_${year}_w${weekNumber}`;
    const now = new Date();
    const plan: GroupTrainingPlanRecord = {
      id: planId,
      groupId,
      year,
      weekNumber,
      title: `Week of ${formatWeekOf(year, weekNumber)} Weekly Training`,
      focusNotes: null,
      status: "published",
      publishedAt: now,
      createdByAccountId: accountId ?? null,
      createdAt: now,
      updatedAt: now,
    };

    const newItem: GroupTrainingPlanItemRecord = {
      id: `tpi_${randomUUID().slice(0, 12)}`,
      planId,
      challengeId,
      customGoalDescription: null,
      targetBenchmark: challenge.defaultTargetGoal ?? null,
      sortOrder: 0,
    };

    await repo.createWeeklyTrainingPlan(plan, [newItem]);
    revalidatePath(`/g/${groupId}`);
    revalidatePath(`/g/${groupId}/training`);
    revalidatePath("/training");
    return { ok: true, data: { planId, alreadyPresent: false } };
  });
}

