import type { z } from "zod";

import { invalid, notAllowed, notFound } from "@/lib/domain/errors";
import type { GroupRepository, TrainingRepository, Transactional } from "@/lib/domain/repositories";
import {
  calculateAttemptPoints,
  calculateMetricValue,
  formatWeekOf,
  getWeekNumberFromDate,
  isBetterMetric,
} from "@/lib/domain/training-calculator";
import type {
  ChallengeTemplateRecord,
  GroupTrainingPlanItemRecord,
  GroupTrainingPlanRecord,
  PersonalTrainingPlanItemRecord,
  PersonalTrainingPlanRecord,
  TrainingResultParticipantRecord,
  TrainingResultRecord,
} from "@/lib/domain/types";
import type {
  personalWeeklyPlanSchema,
  publishWeeklyPlanSchema,
  recordTrainingResultSchema,
  updateTrainingResultSchema,
} from "@/lib/validation/training";

/**
 * Training use cases (#288): recording and editing drill attempts, partner requests, and the
 * group and personal weekly plans. Server actions in app/actions/training.ts parse input,
 * identify the caller and refresh pages; the rules live here.
 *
 * Refusals throw DomainError (#289) with the messages the actions have always shown.
 */

/** The repository steps training needs: its own tables plus roster and group lookups. */
export type TrainingServiceRepository = Transactional<
  TrainingRepository & Pick<GroupRepository, "listPlayers" | "listAccountGroups" | "getGroup" | "isGroupOrganizer">
>;

export interface TrainingServiceDependencies {
  now(): Date;
  /** A new record id that starts with `prefix`, such as `tr_…`. */
  nextId(prefix: string): string;
}

/** Who is acting: the signed-in account, or this device's guest player in the group. */
export interface TrainingActor {
  readonly accountId: string | null;
  readonly guestPlayerId: string | null;
}

export interface WeekOverride {
  readonly year?: number;
  readonly weekNumber?: number;
}

export type RecordTrainingResultInput = z.output<typeof recordTrainingResultSchema>;
export type UpdateTrainingResultInput = z.output<typeof updateTrainingResultSchema>;
export type PublishWeeklyPlanInput = z.output<typeof publishWeeklyPlanSchema>;
export type PersonalWeeklyPlanInput = z.output<typeof personalWeeklyPlanSchema>;

export interface RecordedTrainingResult {
  readonly resultId: string;
  readonly metricValue: number;
  readonly isPersonalBest: boolean;
  readonly pointsEarned: number;
  readonly metTargetBenchmark: boolean;
}

/** A personal or group training week holds at most this many drills. */
const MAX_WEEK_DRILLS = 6;

const GROUP_DRILL_IN_PERSONAL_WEEK = "Group drills cannot be added to an individual training week.";
const PERSONAL_WEEK_FULL = "Your training week already has the maximum of 6 drills.";

export class TrainingService {
  constructor(
    private readonly repository: TrainingServiceRepository,
    private readonly dependencies: TrainingServiceDependencies,
  ) {}

  /** Records an attempt, links any partners, and adds a personal drill to that week's plan. */
  async recordResult(actor: TrainingActor, input: RecordTrainingResultInput): Promise<RecordedTrainingResult> {
    const { accountId, guestPlayerId } = actor;
    const { groupId, scorePrimary, scoreSecondary, partnerScorePrimary, partnerScoreSecondary, participantPlayerIds } = input;
    const repo = this.repository;

    if (!accountId && !guestPlayerId) {
      notAllowed("You must be signed in or registered as a guest to record challenge results.");
    }

    const challenge = await repo.getChallengeTemplate(input.challengeId);
    if (!challenge) notFound("Challenge not found.");

    if (challenge.scope === "group" && challenge.groupId) {
      if (groupId && challenge.groupId !== groupId) {
        notAllowed("This drill belongs to another group.");
      }
      if (!groupId) {
        const challengeGroupPlayers = await repo.listPlayers(challenge.groupId, { includeInactive: false });
        const inChallengeGroup = accountId
          ? challengeGroupPlayers.some((p) => p.accountId === accountId) ||
            (await repo.isGroupOrganizer(challenge.groupId, accountId))
          : challengeGroupPlayers.some((p) => p.id === guestPlayerId);
        if (!inChallengeGroup) {
          notAllowed("You must be a member of this group to record this drill.");
        }
      }
    }

    let loggedByPlayerId: string | null = null;
    let groupPlayers: Awaited<ReturnType<TrainingServiceRepository["listPlayers"]>> | null = null;
    if (groupId) {
      const [group, players] = await Promise.all([
        repo.getGroup(groupId),
        repo.listPlayers(groupId, { includeInactive: false }),
      ]);
      if (!group) notFound("Group not found.");
      const matching = accountId
        ? players.find((p) => p.accountId === accountId)
        : players.find((p) => p.id === guestPlayerId);
      const isOrg = accountId ? await repo.isGroupOrganizer(groupId, accountId) : false;
      if (!matching && !isOrg) {
        notAllowed("You must be a member of this group to record group training results.");
      }
      loggedByPlayerId = matching?.id ?? null;
      groupPlayers = players;
    }

    const recordedAt = this.recordedAt(input.practiceDate);
    const metricValue = calculateMetricValue(challenge.trackingFormat, scorePrimary, scoreSecondary);

    const personalBests = await repo.getPlayerPersonalBests(accountId ?? undefined, loggedByPlayerId ?? undefined);
    const currentBest = personalBests.get(challenge.id);
    const isPersonalBest = currentBest === undefined || isBetterMetric(metricValue, currentBest, challenge.higherIsBetter);

    const { year, weekNumber } = getWeekNumberFromDate(recordedAt);
    let targetBenchmark = challenge.defaultTargetGoal ?? null;
    const weeklyGroupPlan = groupId ? await repo.getWeeklyTrainingPlan(groupId, year, weekNumber) : null;
    const planItem = groupId
      ? weeklyGroupPlan?.items.find((i) => i.challengeId === challenge.id)
      : accountId
      ? (await repo.getPersonalWeeklyTrainingPlan(accountId, year, weekNumber))?.items.find((i) => i.challengeId === challenge.id)
      : undefined;
    if (planItem?.targetBenchmark != null) targetBenchmark = planItem.targetBenchmark;

    const validPlanItemId =
      groupId &&
      input.planItemId &&
      weeklyGroupPlan?.items.some((i) => i.id === input.planItemId && i.challengeId === challenge.id)
        ? input.planItemId
        : null;

    const metTargetBenchmark = Boolean(
      targetBenchmark != null &&
        (challenge.higherIsBetter ? metricValue >= targetBenchmark : metricValue <= targetBenchmark),
    );
    const isFirstAttemptToday = await this.isFirstAttemptOnDay(accountId, loggedByPlayerId, recordedAt);
    const pointsEarned = calculateAttemptPoints({ isPersonalBest, metTargetBenchmark, isFirstAttemptToday });

    const resultId = this.dependencies.nextId("tr");
    const result: TrainingResultRecord = {
      id: resultId,
      accountId: accountId ?? null,
      groupId: groupId ?? null,
      planItemId: validPlanItemId,
      challengeId: challenge.id,
      loggedByPlayerId,
      scorePrimary,
      scoreSecondary: scoreSecondary ?? null,
      metricValue,
      completed: input.completed,
      notes: input.notes ?? null,
      recordedAt,
      version: 1,
    };

    const participants: TrainingResultParticipantRecord[] = [{
      id: this.dependencies.nextId("trp"),
      resultId,
      accountId: accountId ?? null,
      playerId: loggedByPlayerId,
      role: "primary",
      status: "accepted",
    }];

    if (participantPlayerIds && participantPlayerIds.length > 0) {
      const candidatePlayers = groupId
        ? (groupPlayers ?? [])
        : accountId
        ? (
            await Promise.all(
              (await repo.listAccountGroups(accountId)).map((g) => repo.listPlayers(g.id, { includeInactive: false })),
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
          id: this.dependencies.nextId("trp"),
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
        await this.ensureDrillInPersonalWeek(transaction, accountId, challenge, recordedAt);
      }
    });

    return { resultId, metricValue, isPersonalBest, pointsEarned, metTargetBenchmark };
  }

  /** Deletes an attempt (undo) and answers the actor's personal best for that drill afterwards. */
  async deleteResult(actor: TrainingActor, resultId: string, challengeId: string): Promise<number | null> {
    const actorId = actor.accountId ?? actor.guestPlayerId;
    if (!actorId) notAllowed("You must be signed in to undo a result.");

    if (!(await this.repository.deleteTrainingResult(resultId, actorId))) {
      notFound("Couldn't undo this attempt. It may already be removed.");
    }
    return this.personalBest(actor, challengeId);
  }

  /** Edits an attempt's score, date and notes, and answers the actor's personal best afterwards. */
  async updateResult(
    actor: TrainingActor,
    input: UpdateTrainingResultInput,
  ): Promise<{ result: TrainingResultRecord; personalBest: number | null }> {
    const { resultId, challengeId, scorePrimary, scoreSecondary, notes, practiceDate } = input;
    const actorId = actor.accountId ?? actor.guestPlayerId;
    if (!actorId) notAllowed("You must be signed in to edit a result.");

    const recordedAt = this.recordedAt(practiceDate);

    const { updated, actualChallengeId } = await this.repository.transaction(async (transaction) => {
      const existing = await transaction.getTrainingResult(resultId);
      if (!existing || existing.challengeId !== challengeId) {
        notFound("Couldn't update this attempt. It may have been removed.");
      }

      const challenge = await transaction.getChallengeTemplate(existing.challengeId);
      if (!challenge) notFound("Drill not found.");

      const metricValue = calculateMetricValue(challenge.trackingFormat, scorePrimary, scoreSecondary);
      const result = await transaction.updateTrainingResult(resultId, actorId, {
        scorePrimary,
        scoreSecondary: scoreSecondary ?? null,
        metricValue,
        notes: notes ?? null,
        recordedAt,
      });
      if (!result) notFound("Couldn't update this attempt. It may have been removed.");

      if (!existing.groupId && actor.accountId) {
        await this.ensureDrillInPersonalWeek(transaction, actor.accountId, challenge, recordedAt);
      }
      return { updated: result, actualChallengeId: existing.challengeId };
    });

    return { result: updated, personalBest: await this.personalBest(actor, actualChallengeId) };
  }

  /** A partner accepts or rejects being linked to someone else's attempt. */
  async respondToPartnerRequest(
    accountId: string | null,
    participantId: string,
    decision: "accepted" | "rejected",
  ): Promise<void> {
    if (!accountId) notAllowed("You must be signed in to respond to training requests.");
    if (!(await this.repository.respondToPartnerTrainingRequest(participantId, accountId, decision))) {
      notFound("Training request not found or already handled.");
    }
  }

  /**
   * Publishes (or replaces) a group's plan for a week. The caller must already have checked
   * that the account organizes the group.
   */
  async publishGroupPlan(accountId: string | null, input: PublishWeeklyPlanInput): Promise<string> {
    const { groupId, year, weekNumber, title, focusNotes, challengeIds, customGoals, targetBenchmarks } = input;
    const challenges = await Promise.all(challengeIds.map((id) => this.repository.getChallengeTemplate(id)));
    if (challenges.some((c) => c && c.participantFormat === "individual")) {
      invalid("Individual drills cannot be added to a group plan.");
    }

    const plan = this.newGroupPlan(groupId, year, weekNumber, accountId, title, focusNotes ?? null);
    const items: GroupTrainingPlanItemRecord[] = challengeIds.map((challengeId, sortOrder) => ({
      id: this.dependencies.nextId("tpi"),
      planId: plan.id,
      challengeId,
      customGoalDescription: customGoals?.[challengeId] ?? null,
      targetBenchmark: targetBenchmarks?.[challengeId] ?? null,
      sortOrder,
    }));

    await this.repository.createWeeklyTrainingPlan(plan, items);
    return plan.id;
  }

  /** Adds a drill to this week's group plan, creating the plan if needed. Organizers only (checked by the caller). */
  async addDrillToGroupPlan(
    accountId: string | null,
    groupId: string,
    challengeId: string,
  ): Promise<{ planId: string; alreadyPresent: boolean }> {
    const challenge = await this.repository.getChallengeTemplate(challengeId);
    if (!challenge) notFound("Drill not found.");
    if (challenge.participantFormat === "individual") {
      invalid("Individual drills cannot be added to a group plan.");
    }

    const { year, weekNumber } = getWeekNumberFromDate(this.dependencies.now());
    return this.repository.transaction(async (transaction) => {
      const existing = await transaction.getWeeklyTrainingPlan(groupId, year, weekNumber);
      if (existing) {
        if (existing.items.some((i) => i.challengeId === challengeId)) {
          return { planId: existing.plan.id, alreadyPresent: true };
        }
        if (existing.items.length >= MAX_WEEK_DRILLS) {
          invalid("This group's weekly plan already has the maximum of 6 drills.");
        }
        await transaction.createWeeklyTrainingPlan(existing.plan, [
          ...existing.items,
          this.groupItem(existing.plan.id, challengeId, challenge.defaultTargetGoal ?? null, existing.items.length),
        ]);
        return { planId: existing.plan.id, alreadyPresent: false };
      }

      const plan = this.newGroupPlan(
        groupId, year, weekNumber, accountId, `Week of ${formatWeekOf(year, weekNumber)} Weekly Training`, null,
      );
      await transaction.createWeeklyTrainingPlan(plan, [
        this.groupItem(plan.id, challengeId, challenge.defaultTargetGoal ?? null, 0),
      ]);
      return { planId: plan.id, alreadyPresent: false };
    });
  }

  /** Saves (or replaces) the signed-in player's plan for a week. */
  async savePersonalPlan(accountId: string | null, input: PersonalWeeklyPlanInput): Promise<string> {
    if (!accountId) notAllowed("You must be signed in to create a personal training plan.");
    const { year, weekNumber, title, focusNotes, challengeIds, customGoals, targetBenchmarks } = input;

    const challenges = await Promise.all(challengeIds.map((id) => this.repository.getChallengeTemplate(id)));
    if (challenges.some((c) => c && c.participantFormat === "group")) {
      invalid("Group drills cannot be added to an individual plan.");
    }

    const plan = this.newPersonalPlan(accountId, year, weekNumber, title, focusNotes ?? null);
    const items: PersonalTrainingPlanItemRecord[] = challengeIds.map((challengeId, sortOrder) => ({
      ...this.personalItem(plan.id, challengeId, targetBenchmarks?.[challengeId] ?? null, sortOrder),
      customGoalDescription: customGoals?.[challengeId] ?? null,
    }));

    await this.repository.savePersonalWeeklyTrainingPlan(plan, items);
    return plan.id;
  }

  /** Adds a library drill to the player's training week (this week unless another is given). */
  async addDrillToPersonalPlan(
    accountId: string | null,
    challengeId: string,
    weekOverride?: WeekOverride,
  ): Promise<{ planId: string; alreadyPresent: boolean }> {
    if (!accountId) notAllowed("You must be signed in to add drills to your training week.");

    const challenge = await this.repository.getChallengeTemplate(challengeId);
    if (!challenge) notFound("Drill not found.");
    if (challenge.participantFormat === "group") invalid(GROUP_DRILL_IN_PERSONAL_WEEK);

    const { year, weekNumber } = this.targetWeek(weekOverride);
    return this.repository.transaction(async (transaction) => {
      const existing = await transaction.getPersonalWeeklyTrainingPlan(accountId, year, weekNumber);
      if (existing) {
        if (existing.items.some((i) => i.challengeId === challengeId)) {
          return { planId: existing.plan.id, alreadyPresent: true };
        }
        if (existing.items.length >= MAX_WEEK_DRILLS) invalid(PERSONAL_WEEK_FULL);
        await transaction.savePersonalWeeklyTrainingPlan(existing.plan, [
          ...existing.items,
          this.personalItem(existing.plan.id, challengeId, challenge.defaultTargetGoal ?? null, existing.items.length),
        ]);
        return { planId: existing.plan.id, alreadyPresent: false };
      }

      const plan = this.newPersonalWeek(accountId, year, weekNumber);
      await transaction.savePersonalWeeklyTrainingPlan(plan, [
        this.personalItem(plan.id, challengeId, challenge.defaultTargetGoal ?? null, 0),
      ]);
      return { planId: plan.id, alreadyPresent: false };
    });
  }

  /** Removes a drill from the player's training week and renumbers the rest. */
  async removeDrillFromPersonalPlan(
    accountId: string | null,
    challengeId: string,
    weekOverride?: WeekOverride,
  ): Promise<{ planId: string; removed: boolean }> {
    if (!accountId) notAllowed("You must be signed in to modify your training week.");

    const { year, weekNumber } = this.targetWeek(weekOverride);
    return this.repository.transaction(async (transaction) => {
      const existing = await transaction.getPersonalWeeklyTrainingPlan(accountId, year, weekNumber);
      if (!existing || !existing.items.some((i) => i.challengeId === challengeId)) {
        return { planId: existing?.plan.id ?? "", removed: false };
      }

      const remaining = existing.items
        .filter((i) => i.challengeId !== challengeId)
        .map((item, sortOrder) => ({ ...item, sortOrder }));
      await transaction.savePersonalWeeklyTrainingPlan(existing.plan, remaining);
      return { planId: existing.plan.id, removed: true };
    });
  }

  /** Sets a drill's target in the player's training week, adding the drill if it isn't there yet. */
  async setPersonalPlanBenchmark(
    accountId: string | null,
    input: { readonly challengeId: string; readonly targetBenchmark: number | null } & WeekOverride,
  ): Promise<string> {
    if (!accountId) notAllowed("You must be signed in to update drill targets.");

    const { challengeId, targetBenchmark } = input;
    if (!challengeId) invalid("Challenge ID is required.");
    if (
      targetBenchmark != null &&
      (typeof targetBenchmark !== "number" || !Number.isFinite(targetBenchmark) || targetBenchmark < 0)
    ) {
      invalid("Target benchmark must be a positive number.");
    }

    const { year, weekNumber } = this.targetWeek({ year: input.year, weekNumber: input.weekNumber });
    return this.repository.transaction(async (transaction) => {
      const existing = await transaction.getPersonalWeeklyTrainingPlan(accountId, year, weekNumber);

      if (existing) {
        const itemIndex = existing.items.findIndex((i) => i.challengeId === challengeId);
        if (itemIndex !== -1) {
          await transaction.savePersonalWeeklyTrainingPlan(
            existing.plan,
            existing.items.map((item, idx) => (idx === itemIndex ? { ...item, targetBenchmark } : item)),
          );
          return existing.plan.id;
        }
      }

      const challenge = await transaction.getChallengeTemplate(challengeId);
      if (!challenge) notFound("Drill not found.");
      if (challenge.participantFormat === "group") invalid(GROUP_DRILL_IN_PERSONAL_WEEK);

      if (existing) {
        if (existing.items.length >= MAX_WEEK_DRILLS) invalid(PERSONAL_WEEK_FULL);
        await transaction.savePersonalWeeklyTrainingPlan(existing.plan, [
          ...existing.items,
          this.personalItem(existing.plan.id, challengeId, targetBenchmark, existing.items.length),
        ]);
        return existing.plan.id;
      }

      const plan = this.newPersonalWeek(accountId, year, weekNumber);
      await transaction.savePersonalWeeklyTrainingPlan(plan, [this.personalItem(plan.id, challengeId, targetBenchmark, 0)]);
      return plan.id;
    });
  }

  /** Copies drills (and targets) from the most recent prior personal week into the target week. */
  async copyPreviousPersonalWeek(
    accountId: string | null,
    weekOverride?: WeekOverride,
  ): Promise<{ planId: string; copiedCount: number }> {
    if (!accountId) notAllowed("You must be signed in to copy a training week.");

    const { year, weekNumber } = this.targetWeek(weekOverride);
    return this.repository.transaction(async (transaction) => {
      const allPlans = await transaction.listPersonalTrainingPlans(accountId);
      const source = allPlans
        .filter(
          (p) =>
            p.items.length > 0 &&
            (p.plan.year < year || (p.plan.year === year && p.plan.weekNumber < weekNumber)),
        )
        .sort((a, b) => b.plan.year - a.plan.year || b.plan.weekNumber - a.plan.weekNumber)[0];

      if (!source) {
        notFound("No previous training week found to copy.");
      }

      const existing = await transaction.getPersonalWeeklyTrainingPlan(accountId, year, weekNumber);
      const plan = existing?.plan ?? this.newPersonalWeek(accountId, year, weekNumber);
      const existingItems = existing?.items ?? [];
      const existingIds = new Set(existingItems.map((i) => i.challengeId));

      const toAdd: PersonalTrainingPlanItemRecord[] = [];
      for (const item of source.items) {
        if (existingItems.length + toAdd.length >= MAX_WEEK_DRILLS) break;
        if (existingIds.has(item.challengeId)) continue;
        if (item.challenge?.participantFormat === "group") continue;
        toAdd.push({
          ...this.personalItem(
            plan.id,
            item.challengeId,
            item.targetBenchmark ?? null,
            existingItems.length + toAdd.length,
          ),
          customGoalDescription: item.customGoalDescription ?? null,
        });
      }

      if (toAdd.length === 0) {
        return { planId: plan.id, copiedCount: 0 };
      }

      await transaction.savePersonalWeeklyTrainingPlan(plan, [...existingItems, ...toAdd]);
      return { planId: plan.id, copiedCount: toAdd.length };
    });
  }

  /** A drill attempt counts toward its week: add a personal drill to that week if there is room. */
  private async ensureDrillInPersonalWeek(
    repo: TrainingRepository,
    accountId: string,
    challenge: ChallengeTemplateRecord,
    recordedAt: Date,
  ): Promise<void> {
    if (challenge.participantFormat === "group") return;
    const { year, weekNumber } = getWeekNumberFromDate(recordedAt);
    const existing = await repo.getPersonalWeeklyTrainingPlan(accountId, year, weekNumber);
    if (existing) {
      if (!existing.items.some((i) => i.challengeId === challenge.id) && existing.items.length < MAX_WEEK_DRILLS) {
        await repo.savePersonalWeeklyTrainingPlan(existing.plan, [
          ...existing.items,
          this.personalItem(existing.plan.id, challenge.id, challenge.defaultTargetGoal ?? null, existing.items.length),
        ]);
      }
      return;
    }
    const plan = this.newPersonalWeek(accountId, year, weekNumber);
    await repo.savePersonalWeeklyTrainingPlan(plan, [
      this.personalItem(plan.id, challenge.id, challenge.defaultTargetGoal ?? null, 0),
    ]);
  }

  private async isFirstAttemptOnDay(
    accountId: string | null,
    guestPlayerId: string | null,
    recordedAt: Date,
  ): Promise<boolean> {
    const dayStart = new Date(recordedAt.getFullYear(), recordedAt.getMonth(), recordedAt.getDate(), 0, 0, 0, 0);
    const dayEnd = new Date(dayStart);
    dayEnd.setDate(dayEnd.getDate() + 1);

    if (accountId) {
      const recent = await this.repository.listAccountTrainingResultsSince(accountId, dayStart);
      return !recent.some((r) => r.recordedAt >= dayStart && r.recordedAt < dayEnd);
    }
    if (guestPlayerId) {
      const latest = await this.repository.getPlayerLatestTrainingResults(undefined, guestPlayerId);
      for (const r of latest.values()) {
        if (r.recordedAt >= dayStart && r.recordedAt < dayEnd) return false;
      }
    }
    return true;
  }

  private async personalBest(actor: TrainingActor, challengeId: string): Promise<number | null> {
    const bests = await this.repository.getPlayerPersonalBests(
      actor.accountId ?? undefined,
      actor.accountId ? undefined : actor.guestPlayerId ?? undefined,
    );
    return bests.get(challengeId) ?? null;
  }

  /**
   * When an attempt happened: now for today (or no date), otherwise noon on the practice day,
   * in the server's time zone.
   */
  private recordedAt(practiceDate?: string): Date {
    const now = this.dependencies.now();
    if (!practiceDate) return now;
    const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
    if (practiceDate === today) return now;
    const [y, m, d] = practiceDate.split("-").map(Number);
    if (!y || !m || !d) return now;
    return new Date(y, m - 1, d, 12, 0, 0, 0);
  }

  /** The week a personal plan change applies to: a valid override, else the current week. */
  private targetWeek(override?: WeekOverride): { year: number; weekNumber: number } {
    if (
      override?.year !== undefined &&
      override?.weekNumber !== undefined &&
      Number.isInteger(override.year) &&
      Number.isInteger(override.weekNumber) &&
      override.year >= 2020 &&
      override.year <= 2100 &&
      override.weekNumber >= 1 &&
      override.weekNumber <= 53
    ) {
      return { year: override.year, weekNumber: override.weekNumber };
    }
    return getWeekNumberFromDate(this.dependencies.now());
  }

  private newPersonalWeek(accountId: string, year: number, weekNumber: number): PersonalTrainingPlanRecord {
    return this.newPersonalPlan(accountId, year, weekNumber, `Week of ${formatWeekOf(year, weekNumber)} Training Week`, null);
  }

  private newPersonalPlan(
    accountId: string,
    year: number,
    weekNumber: number,
    title: string,
    focusNotes: string | null,
  ): PersonalTrainingPlanRecord {
    const now = this.dependencies.now();
    return {
      id: `ptp_${accountId}_${year}_w${weekNumber}`,
      accountId,
      year,
      weekNumber,
      title,
      focusNotes,
      status: "active",
      createdAt: now,
      updatedAt: now,
    };
  }

  private personalItem(
    planId: string,
    challengeId: string,
    targetBenchmark: number | null,
    sortOrder: number,
  ): PersonalTrainingPlanItemRecord {
    return { id: this.dependencies.nextId("ptpi"), planId, challengeId, customGoalDescription: null, targetBenchmark, sortOrder };
  }

  private newGroupPlan(
    groupId: string,
    year: number,
    weekNumber: number,
    accountId: string | null,
    title: string,
    focusNotes: string | null,
  ): GroupTrainingPlanRecord {
    const now = this.dependencies.now();
    return {
      id: `tp_${groupId}_${year}_w${weekNumber}`,
      groupId,
      year,
      weekNumber,
      title,
      focusNotes,
      status: "published",
      publishedAt: now,
      createdByAccountId: accountId ?? null,
      createdAt: now,
      updatedAt: now,
    };
  }

  private groupItem(
    planId: string,
    challengeId: string,
    targetBenchmark: number | null,
    sortOrder: number,
  ): GroupTrainingPlanItemRecord {
    return { id: this.dependencies.nextId("tpi"), planId, challengeId, customGoalDescription: null, targetBenchmark, sortOrder };
  }
}

