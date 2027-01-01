import { calculateTotalPracticePoints, calculateWeeklyStreak, getWeekRange } from "@/lib/domain/training-calculator";
import type {
  ChallengeTemplateRecord,
  GroupTrainingPlanRecord,
  GroupTrainingPlanItemRecord,
  PersonalTrainingPlanRecord,
  PersonalTrainingPlanItemRecord,
  TrainingResultRecord,
  TrainingResultParticipantRecord,
  PartnerTrainingRequest,
  TrainingProgressSummary,
} from "@/lib/domain/types";
import type { TrainingRepository } from "@/lib/domain/repositories";
import { InMemoryArea } from "./state";

/** In-memory drills, training plans and results (#290), the test twin of the Postgres area. */
export class InMemoryTrainingRepository extends InMemoryArea implements TrainingRepository {
  async listChallengeTemplates(groupId?: string): Promise<readonly ChallengeTemplateRecord[]> {
    return structuredClone(
      this.state.challengeTemplates.filter(
        (c) => c.isActive && (c.scope === "system" || c.groupId === groupId),
      ),
    );
  }

  async getChallengeTemplate(id: string): Promise<ChallengeTemplateRecord | null> {
    const item = this.state.challengeTemplates.find((c) => c.id === id);
    return item ? structuredClone(item) : null;
  }

  async getWeeklyTrainingPlan(
    groupId: string,
    year: number,
    weekNumber: number,
  ): Promise<{ plan: GroupTrainingPlanRecord; items: readonly GroupTrainingPlanItemRecord[] } | null> {
    const plan = this.state.trainingPlans.find(
      (p) => p.groupId === groupId && p.year === year && p.weekNumber === weekNumber,
    );
    if (!plan) return null;
    const items = this.state.trainingPlanItems
      .filter((i) => i.planId === plan.id)
      .map((i) => ({
        ...i,
        challenge: this.state.challengeTemplates.find((c) => c.id === i.challengeId),
      }))
      .sort((a, b) => a.sortOrder - b.sortOrder);

    return {
      plan: structuredClone(plan),
      items: structuredClone(items),
    };
  }

  async listActiveGroupTrainingPlans(
    groupIds: readonly string[],
  ): Promise<readonly { plan: GroupTrainingPlanRecord; groupName: string; challengeCount: number; completedCount: number }[]> {
    const plans = this.state.trainingPlans.filter(
      (p) => groupIds.includes(p.groupId) && p.status === "published",
    );
    return plans.map((p) => {
      const group = this.state.groups.find((g) => g.id === p.groupId);
      const items = this.state.trainingPlanItems.filter((i) => i.planId === p.id);
      return {
        plan: structuredClone(p),
        groupName: group?.name ?? "Group",
        challengeCount: items.length,
        completedCount: 0,
      };
    });
  }

  async createWeeklyTrainingPlan(
    plan: GroupTrainingPlanRecord,
    items: readonly GroupTrainingPlanItemRecord[],
  ): Promise<void> {
    const existingIdx = this.state.trainingPlans.findIndex(
      (p) => p.groupId === plan.groupId && p.year === plan.year && p.weekNumber === plan.weekNumber,
    );
    if (existingIdx !== -1) {
      this.state.trainingPlans[existingIdx] = structuredClone(plan);
    } else {
      this.state.trainingPlans.push(structuredClone(plan));
    }
    this.state.trainingPlanItems = this.state.trainingPlanItems.filter((i) => i.planId !== plan.id);
    for (const item of items) {
      this.state.trainingPlanItems.push(structuredClone(item));
    }
    this.repository.writeCount += 1;
  }

  async recordTrainingResult(
    result: TrainingResultRecord,
    participants: readonly TrainingResultParticipantRecord[],
  ): Promise<void> {
    this.state.trainingResults.push(structuredClone(result));
    for (const p of participants) {
      this.state.trainingParticipants.push(structuredClone(p));
    }
    this.repository.writeCount += 1;
  }

  async getTrainingResult(resultId: string): Promise<TrainingResultRecord | null> {
    const found = this.state.trainingResults.find((r) => r.id === resultId);
    return found ? structuredClone(found) : null;
  }

  async listTrainingResultsForChallenge(
    challengeId: string,
    options?: { accountId?: string; playerId?: string; groupId?: string; limit?: number },
  ): Promise<readonly TrainingResultRecord[]> {
    let results = this.state.trainingResults.filter((r) => r.challengeId === challengeId);
    if (options?.groupId) {
      results = results.filter((r) => r.groupId === options.groupId);
    }
    if (options?.accountId) {
      results = results.filter((r) => {
        if (r.accountId === options.accountId) return true;
        return this.state.trainingParticipants.some(
          (p) => p.resultId === r.id && p.accountId === options.accountId && (p.status ?? "accepted") === "accepted",
        );
      });
    } else if (options?.playerId) {
      results = results.filter((r) => {
        if (r.loggedByPlayerId === options.playerId) return true;
        return this.state.trainingParticipants.some(
          (p) => p.resultId === r.id && p.playerId === options.playerId && (p.status ?? "accepted") === "accepted",
        );
      });
    }
    results.sort((a, b) => b.recordedAt.getTime() - a.recordedAt.getTime());
    if (options?.limit) {
      results = results.slice(0, options.limit);
    }

    return this.attachParticipants(results, options?.accountId);
  }

  private attachParticipants(results: readonly TrainingResultRecord[], forAccountId?: string): TrainingResultRecord[] {
    return results.map((r) => {
      const participants = this.state.trainingParticipants
        .filter((p) => p.resultId === r.id)
        .map((p) => {
          const pl = p.playerId ? this.state.players.find((pl) => pl.id === p.playerId) : undefined;
          const acc = p.accountId ? this.state.playerAccounts.find((a) => a.id === p.accountId) : undefined;
          return {
            ...structuredClone(p),
            status: p.status ?? "accepted",
            playerName: pl?.name ?? acc?.name ?? undefined,
            playerUsername: acc?.username ?? undefined,
          };
        });
      if (forAccountId && r.accountId !== forAccountId) {
        const myPart = participants.find((p) => p.accountId === forAccountId && (p.status ?? "accepted") === "accepted");
        if (myPart && myPart.metricValue != null) {
          return {
            ...structuredClone(r),
            scorePrimary: myPart.scorePrimary ?? r.scorePrimary,
            scoreSecondary: myPart.scoreSecondary ?? r.scoreSecondary,
            metricValue: myPart.metricValue,
            participants,
          };
        }
      }
      return { ...structuredClone(r), participants };
    });
  }

  async listTrainingResultsForPlan(planId: string): Promise<readonly TrainingResultRecord[]> {
    const planItemIds = new Set(
      this.state.trainingPlanItems.filter((i) => i.planId === planId).map((i) => i.id),
    );
    return structuredClone(
      this.state.trainingResults.filter((r) => r.planItemId && planItemIds.has(r.planItemId)),
    );
  }

  private resolveMetricForActor(r: TrainingResultRecord, accountId?: string, playerId?: string): number {
    if (accountId && r.accountId !== accountId) {
      const part = this.state.trainingParticipants.find(
        (p) => p.resultId === r.id && p.accountId === accountId && (p.status ?? "accepted") === "accepted",
      );
      if (part?.metricValue != null) return part.metricValue;
    }
    if (playerId && r.loggedByPlayerId !== playerId) {
      const part = this.state.trainingParticipants.find(
        (p) => p.resultId === r.id && p.playerId === playerId && (p.status ?? "accepted") === "accepted",
      );
      if (part?.metricValue != null) return part.metricValue;
    }
    return r.metricValue;
  }

  async getPlayerPersonalBests(
    accountId?: string,
    playerId?: string,
  ): Promise<ReadonlyMap<string, number>> {
    const map = new Map<string, number>();
    const results = this.state.trainingResults.filter((r) => {
      if (
        accountId &&
        (r.accountId === accountId ||
          this.state.trainingParticipants.some(
            (p) => p.resultId === r.id && p.accountId === accountId && (p.status ?? "accepted") === "accepted",
          ))
      ) {
        return true;
      }
      if (
        playerId &&
        (r.loggedByPlayerId === playerId ||
          this.state.trainingParticipants.some(
            (p) => p.resultId === r.id && p.playerId === playerId && (p.status ?? "accepted") === "accepted",
          ))
      ) {
        return true;
      }
      return false;
    });

    for (const r of results) {
      const challenge = this.state.challengeTemplates.find((c) => c.id === r.challengeId);
      const higherIsBetter = challenge?.higherIsBetter ?? true;
      const metric = this.resolveMetricForActor(r, accountId, playerId);
      const currentBest = map.get(r.challengeId);
      if (currentBest === undefined) {
        map.set(r.challengeId, metric);
      } else if (higherIsBetter && metric > currentBest) {
        map.set(r.challengeId, metric);
      } else if (!higherIsBetter && metric < currentBest) {
        map.set(r.challengeId, metric);
      }
    }
    return map;
  }

  async listAccountTrainingResultsSince(accountId: string, since: Date): Promise<readonly TrainingResultRecord[]> {
    return structuredClone(
      this.state.trainingResults
        .filter((r) =>
          (r.accountId === accountId ||
            this.state.trainingParticipants.some(
              (p) => p.resultId === r.id && p.accountId === accountId && (p.status ?? "accepted") === "accepted",
            )) &&
          r.recordedAt.getTime() >= since.getTime(),
        )
        .sort((a, b) => b.recordedAt.getTime() - a.recordedAt.getTime()),
    );
  }

  async getPlayerLatestTrainingResults(
    accountId?: string,
    playerId?: string,
  ): Promise<ReadonlyMap<string, TrainingResultRecord>> {
    const latest = new Map<string, TrainingResultRecord>();
    if (!accountId && !playerId) return latest;

    for (const r of this.state.trainingResults) {
      const mine =
        (accountId &&
          (r.accountId === accountId ||
            this.state.trainingParticipants.some(
              (p) => p.resultId === r.id && p.accountId === accountId && (p.status ?? "accepted") === "accepted",
            ))) ||
        (!accountId &&
          playerId &&
          (r.loggedByPlayerId === playerId ||
            this.state.trainingParticipants.some(
              (p) => p.resultId === r.id && p.playerId === playerId && (p.status ?? "accepted") === "accepted",
            )));
      if (!mine) continue;
      const current = latest.get(r.challengeId);
      // Results are stored in insertion order, so ">=" keeps the later of two same-instant results.
      if (!current || r.recordedAt.getTime() >= current.recordedAt.getTime()) {
        latest.set(r.challengeId, r);
      }
    }
    return new Map([...latest].map(([id, r]) => [id, structuredClone(r)]));
  }

  async getPlayerTrainingProgress(
    accountId?: string,
    playerId?: string,
  ): Promise<TrainingProgressSummary> {
    const pbs = await this.repository.getPlayerPersonalBests(accountId, playerId);
    const results = this.state.trainingResults.filter((r) => {
      if (
        accountId &&
        (r.accountId === accountId ||
          this.state.trainingParticipants.some(
            (p) => p.resultId === r.id && p.accountId === accountId && (p.status ?? "accepted") === "accepted",
          ))
      ) {
        return true;
      }
      if (
        playerId &&
        (r.loggedByPlayerId === playerId ||
          this.state.trainingParticipants.some(
            (p) => p.resultId === r.id && p.playerId === playerId && (p.status ?? "accepted") === "accepted",
          ))
      ) {
        return true;
      }
      return false;
    });

    const totalDaysPracticed = new Set(results.map((r) => r.recordedAt.toISOString().slice(0, 10))).size;
    return {
      totalCompleted: results.length,
      personalBestsCount: pbs.size,
      totalImprovementPoints: calculateTotalPracticePoints({
        totalCompleted: results.length,
        totalDaysPracticed,
        personalBestsCount: pbs.size,
      }),
      currentStreakDays: totalDaysPracticed,
      currentStreakWeeks: calculateWeeklyStreak(results.map((r) => r.recordedAt)),
      totalDaysPracticed,
    };
  }

  private isGroupOrganizer(groupId: string, actorId: string): boolean {
    const group = this.state.groups.find((g) => g.id === groupId);
    if (group?.ownerAccountId === actorId) return true;
    return this.state.groupOrganizers.some((o) => o.groupId === groupId && o.accountId === actorId);
  }

  async deleteTrainingResult(resultId: string, actorId: string): Promise<boolean> {
    const idx = this.state.trainingResults.findIndex((r) => r.id === resultId);
    if (idx === -1) return false;
    const r = this.state.trainingResults[idx];
    const isOwner = r.accountId === actorId || r.loggedByPlayerId === actorId;
    const isOrg = r.groupId ? this.isGroupOrganizer(r.groupId, actorId) : false;
    if (isOwner || isOrg) {
      this.state.trainingResults.splice(idx, 1);
      this.state.trainingParticipants = this.state.trainingParticipants.filter((p) => p.resultId !== resultId);
      this.repository.writeCount += 1;
      return true;
    }

    const beforeLen = this.state.trainingParticipants.length;
    this.state.trainingParticipants = this.state.trainingParticipants.filter(
      (p) => !(p.resultId === resultId && (p.accountId === actorId || p.playerId === actorId)),
    );
    if (this.state.trainingParticipants.length === beforeLen) return false;
    this.repository.writeCount += 1;
    return true;
  }

  async updateTrainingResult(
    resultId: string,
    actorId: string,
    updates: {
      readonly scorePrimary: number;
      readonly scoreSecondary?: number | null;
      readonly metricValue: number;
      readonly notes?: string | null;
      readonly recordedAt: Date;
    },
  ): Promise<TrainingResultRecord | null> {
    const idx = this.state.trainingResults.findIndex((r) => r.id === resultId);
    if (idx === -1) return null;
    const r = this.state.trainingResults[idx];
    const isOwner = r.accountId === actorId || r.loggedByPlayerId === actorId;

    if (!isOwner) {
      const partIdx = this.state.trainingParticipants.findIndex(
        (p) =>
          p.resultId === resultId &&
          (p.accountId === actorId || p.playerId === actorId) &&
          (p.status ?? "accepted") === "accepted",
      );
      if (partIdx !== -1) {
        const part = this.state.trainingParticipants[partIdx];
        this.state.trainingParticipants[partIdx] = {
          ...part,
          scorePrimary: updates.scorePrimary,
          scoreSecondary: updates.scoreSecondary ?? null,
          metricValue: updates.metricValue,
        };
        this.repository.writeCount += 1;
        const attached = this.attachParticipants([r])[0];
        if (!attached) return null;
        return {
          ...attached,
          scorePrimary: updates.scorePrimary,
          scoreSecondary: updates.scoreSecondary ?? null,
          metricValue: updates.metricValue,
        };
      }

      const isOrg = r.groupId ? this.isGroupOrganizer(r.groupId, actorId) : false;
      if (!isOrg) return null;
    }

    const updated: TrainingResultRecord = {
      ...r,
      scorePrimary: updates.scorePrimary,
      scoreSecondary: updates.scoreSecondary ?? null,
      metricValue: updates.metricValue,
      notes: updates.notes ?? null,
      recordedAt: updates.recordedAt,
      version: r.version + 1,
    };
    this.state.trainingResults[idx] = updated;
    this.repository.writeCount += 1;
    return this.attachParticipants([updated])[0] ?? null;
  }

  async listPendingPartnerTrainingRequests(accountId: string): Promise<readonly PartnerTrainingRequest[]> {
    const pending = this.state.trainingParticipants.filter(
      (p) => p.accountId === accountId && p.role === "partner" && (p.status ?? "accepted") === "pending",
    );

    const requests: PartnerTrainingRequest[] = [];
    for (const p of pending) {
      const r = this.state.trainingResults.find((res) => res.id === p.resultId);
      if (!r) continue;
      const challenge = this.state.challengeTemplates.find((c) => c.id === r.challengeId);
      if (!challenge) continue;
      const recAcc = r.accountId ? this.state.playerAccounts.find((a) => a.id === r.accountId) : undefined;
      requests.push({
        participantId: p.id,
        resultId: r.id,
        challengeId: challenge.id,
        challengeTitle: challenge.title,
        trackingFormat: challenge.trackingFormat,
        scoreUnit: challenge.scoreUnit,
        recordedByName: recAcc?.name ?? "A training partner",
        recordedByUsername: recAcc?.username ?? null,
        recorderScorePrimary: r.scorePrimary,
        recorderScoreSecondary: r.scoreSecondary ?? null,
        recorderMetricValue: r.metricValue,
        partnerScorePrimary: p.scorePrimary ?? r.scorePrimary,
        partnerScoreSecondary: p.scoreSecondary ?? r.scoreSecondary ?? null,
        partnerMetricValue: p.metricValue ?? r.metricValue,
        notes: r.notes ?? null,
        recordedAt: new Date(r.recordedAt),
      });
    }

    return requests.sort((a, b) => b.recordedAt.getTime() - a.recordedAt.getTime());
  }

  async respondToPartnerTrainingRequest(
    participantId: string,
    accountId: string,
    decision: "accepted" | "rejected",
  ): Promise<boolean> {
    const idx = this.state.trainingParticipants.findIndex(
      (p) =>
        p.id === participantId &&
        p.accountId === accountId &&
        p.role === "partner" &&
        (p.status ?? "accepted") === "pending",
    );
    if (idx === -1) return false;
    this.state.trainingParticipants[idx] = {
      ...this.state.trainingParticipants[idx],
      status: decision,
    };
    this.repository.writeCount += 1;
    return true;
  }

  async getPersonalWeeklyTrainingPlan(
    accountId: string,
    year: number,
    weekNumber: number,
  ): Promise<{ plan: PersonalTrainingPlanRecord; items: readonly PersonalTrainingPlanItemRecord[] } | null> {
    const plan = this.state.personalTrainingPlans.find(
      (p) => p.accountId === accountId && p.year === year && p.weekNumber === weekNumber,
    );
    if (!plan) return null;
    const items = this.state.personalTrainingPlanItems
      .filter((i) => i.planId === plan.id)
      .map((i) => ({
        ...i,
        challenge: this.state.challengeTemplates.find((c) => c.id === i.challengeId),
      }))
      .sort((a, b) => a.sortOrder - b.sortOrder);

    return {
      plan: structuredClone(plan),
      items: structuredClone(items),
    };
  }

  async savePersonalWeeklyTrainingPlan(
    plan: PersonalTrainingPlanRecord,
    items: readonly PersonalTrainingPlanItemRecord[],
  ): Promise<void> {
    const existingIdx = this.state.personalTrainingPlans.findIndex(
      (p) => p.accountId === plan.accountId && p.year === plan.year && p.weekNumber === plan.weekNumber,
    );
    if (existingIdx !== -1) {
      this.state.personalTrainingPlans[existingIdx] = structuredClone(plan);
    } else {
      this.state.personalTrainingPlans.push(structuredClone(plan));
    }
    this.state.personalTrainingPlanItems = this.state.personalTrainingPlanItems.filter((i) => i.planId !== plan.id);
    for (const item of items) {
      this.state.personalTrainingPlanItems.push(structuredClone(item));
    }
    this.repository.writeCount += 1;
  }

  async listTrainingResultsForPersonalPlan(planId: string): Promise<readonly TrainingResultRecord[]> {
    const plan = this.state.personalTrainingPlans.find((p) => p.id === planId);
    if (!plan) return [];
    const planChallengeIds = new Set(
      this.state.personalTrainingPlanItems.filter((i) => i.planId === planId).map((i) => i.challengeId),
    );

    const { start, end } = getWeekRange(plan.year, plan.weekNumber);
    const results = this.state.trainingResults.filter((r) => {
      if (r.accountId !== plan.accountId) return false;
      if (!planChallengeIds.has(r.challengeId)) return false;
      const recordedAt = new Date(r.recordedAt).getTime();
      return recordedAt >= start.getTime() && recordedAt < end.getTime();
    });

    return structuredClone(results);
  }

  async listPersonalTrainingPlans(
    accountId: string,
  ): Promise<readonly { plan: PersonalTrainingPlanRecord; items: readonly PersonalTrainingPlanItemRecord[]; completedChallengeIds: readonly string[] }[]> {
    const plans = this.state.personalTrainingPlans
      .filter((p) => p.accountId === accountId)
      .sort((a, b) => b.year - a.year || b.weekNumber - a.weekNumber);

    const challengeMap = new Map(this.state.challengeTemplates.map((c) => [c.id, c]));

    return plans.map((plan) => {
      const items = this.state.personalTrainingPlanItems
        .filter((i) => i.planId === plan.id)
        .map((item) => ({
          ...item,
          challenge: challengeMap.get(item.challengeId),
        }))
        .sort((a, b) => a.sortOrder - b.sortOrder);

      const { start, end } = getWeekRange(plan.year, plan.weekNumber);
      const results = this.state.trainingResults.filter((r) => {
        const isParticipant =
          r.accountId === accountId ||
          this.state.trainingParticipants.some(
            (p: TrainingResultParticipantRecord) =>
              p.resultId === r.id && p.accountId === accountId && (p.status ?? "accepted") === "accepted",
          );
        if (!isParticipant) return false;
        const recordedAt = new Date(r.recordedAt).getTime();
        return (
          recordedAt >= start.getTime() &&
          recordedAt < end.getTime() &&
          items.some((i) => i.challengeId === r.challengeId)
        );
      });

      const completedChallengeIds = Array.from(new Set(results.map((r) => r.challengeId)));
      return {
        plan: structuredClone(plan),
        items: structuredClone(items),
        completedChallengeIds,
      };
    });
  }

  async listAccountTrainingResults(
    accountId: string,
    limit: number = 1000,
  ): Promise<readonly TrainingResultRecord[]> {
    const results = this.state.trainingResults
      .filter((r) => {
        return (
          r.accountId === accountId ||
          this.state.trainingParticipants.some(
            (p: TrainingResultParticipantRecord) =>
              p.resultId === r.id && p.accountId === accountId && (p.status ?? "accepted") === "accepted",
          )
        );
      })
      .sort((a, b) => new Date(b.recordedAt).getTime() - new Date(a.recordedAt).getTime())
      .slice(0, limit);

    return this.attachParticipants(results, accountId);
  }
}
