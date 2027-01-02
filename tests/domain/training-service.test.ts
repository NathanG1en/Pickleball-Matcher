import { beforeEach, describe, expect, it } from "vitest";

import { DomainError } from "@/lib/domain/errors";
import { getWeekNumberFromDate } from "@/lib/domain/training-calculator";
import { TrainingService } from "@/lib/domain/training-service";
import type { ChallengeTemplateRecord } from "@/lib/domain/types";
import { InMemoryRepositories } from "@/test-support/in-memory-repositories";

const NOW = new Date(2026, 5, 10, 9, 0, 0); // a Wednesday
const signedIn = { accountId: "acc-1", guestPlayerId: null };
const nobody = { accountId: null, guestPlayerId: null };

function challenge(id: string, participantFormat: ChallengeTemplateRecord["participantFormat"], extra: Partial<ChallengeTemplateRecord> = {}): ChallengeTemplateRecord {
  return {
    id,
    scope: "system",
    title: id,
    slug: id,
    description: id,
    instructions: id,
    skillCategory: "dinking",
    participantFormat,
    trackingFormat: "highest_score",
    scoreUnit: "points",
    higherIsBetter: true,
    isActive: true,
    createdAt: NOW,
    updatedAt: NOW,
    ...extra,
  };
}

const recordInput = (challengeId: string, extra: Record<string, unknown> = {}) => ({
  challengeId,
  scorePrimary: 10,
  completed: true,
  participantPlayerIds: [] as string[],
  ...extra,
});

describe("TrainingService", () => {
  let repository: InMemoryRepositories;
  let service: TrainingService;

  beforeEach(() => {
    repository = new InMemoryRepositories({
      groups: [{ id: "g1", name: "Group", createdAt: NOW }],
      players: [
        { id: "p1", groupId: "g1", name: "Ann", initialRating: 1000, rating: 1000, ratedGamesPlayed: 0, active: true, accountId: "acc-1" },
        { id: "p2", groupId: "g1", name: "Bea", initialRating: 1000, rating: 1000, ratedGamesPlayed: 0, active: true, accountId: "acc-2" },
        { id: "guest-1", groupId: "g1", name: "Cat", initialRating: 1000, rating: 1000, ratedGamesPlayed: 0, active: true },
      ],
      challengeTemplates: [
        challenge("solo", "individual", { defaultTargetGoal: 20 }),
        challenge("pair", "partner"),
        challenge("team", "group"),
      ],
    });
    let id = 0;
    service = new TrainingService(repository, { now: () => NOW, nextId: (prefix) => `${prefix}_${++id}` });
  });

  it("records an attempt with ids and time from its dependencies and adds the drill to that week", async () => {
    const recorded = await service.recordResult(signedIn, recordInput("solo", { scorePrimary: 25 }));

    expect(recorded).toEqual({ resultId: "tr_1", metricValue: 25, isPersonalBest: true, pointsEarned: expect.any(Number), metTargetBenchmark: true });
    expect(repository.state.trainingResults[0]).toMatchObject({ id: "tr_1", recordedAt: NOW, accountId: "acc-1" });
    const { year, weekNumber } = getWeekNumberFromDate(NOW);
    const week = await repository.getPersonalWeeklyTrainingPlan("acc-1", year, weekNumber);
    expect(week?.items.map((item) => item.challengeId)).toEqual(["solo"]);
  });

  it("records a guest's attempt against their roster row and links partners once each", async () => {
    await service.recordResult(
      { accountId: null, guestPlayerId: "guest-1" },
      recordInput("pair", { groupId: "g1", participantPlayerIds: ["p2", "p2", "guest-1", "missing"] }),
    );

    expect(repository.state.trainingResults[0]).toMatchObject({ loggedByPlayerId: "guest-1", accountId: null });
    expect(repository.state.trainingParticipants.map((p) => [p.playerId, p.role, p.status])).toEqual([
      ["guest-1", "primary", "accepted"],
      ["p2", "partner", "pending"],
    ]);
  });

  it("refuses visitors who are neither signed in nor a guest, and unknown drills", async () => {
    await expect(service.recordResult(nobody, recordInput("solo"))).rejects.toThrow(
      "You must be signed in or registered as a guest to record challenge results.",
    );
    await expect(service.recordResult(signedIn, recordInput("nope"))).rejects.toMatchObject({
      code: "NOT_FOUND",
      message: "Challenge not found.",
    });
    expect(repository.state.trainingResults).toHaveLength(0);
  });

  it("undoes and edits only existing attempts and answers the personal best afterwards", async () => {
    const first = await service.recordResult(signedIn, recordInput("solo", { scorePrimary: 30 }));
    await service.recordResult(signedIn, recordInput("solo", { scorePrimary: 12 }));

    expect(await service.deleteResult(signedIn, first.resultId, "solo")).toBe(12);
    await expect(service.deleteResult(signedIn, first.resultId, "solo")).rejects.toThrow(
      "Couldn't undo this attempt. It may already be removed.",
    );
    await expect(
      service.updateResult(signedIn, { resultId: first.resultId, challengeId: "solo", scorePrimary: 5 }),
    ).rejects.toThrow("Couldn't update this attempt. It may have been removed.");
    await expect(service.deleteResult(nobody, "x", "solo")).rejects.toThrow("You must be signed in to undo a result.");
  });

  it("keeps a personal week to six drills and refuses group drills in it", async () => {
    for (let i = 0; i < 6; i += 1) {
      repository.state.challengeTemplates.push(challenge(`extra-${i}`, "individual"));
      await service.addDrillToPersonalPlan("acc-1", `extra-${i}`);
    }
    await expect(service.addDrillToPersonalPlan("acc-1", "solo")).rejects.toThrow(
      "Your training week already has the maximum of 6 drills.",
    );
    await expect(service.addDrillToPersonalPlan("acc-1", "team")).rejects.toThrow(
      "Group drills cannot be added to an individual training week.",
    );
    expect(await service.addDrillToPersonalPlan("acc-1", "extra-0")).toMatchObject({ alreadyPresent: true });
    await expect(service.addDrillToPersonalPlan(null, "solo")).rejects.toThrow(
      "You must be signed in to add drills to your training week.",
    );
  });

  it("removes a drill and renumbers the rest, and sets a target by adding the drill when missing", async () => {
    await service.addDrillToPersonalPlan("acc-1", "solo");
    await service.addDrillToPersonalPlan("acc-1", "pair");
    await service.removeDrillFromPersonalPlan("acc-1", "solo");
    await service.setPersonalPlanBenchmark("acc-1", { challengeId: "solo", targetBenchmark: 40 });

    const { year, weekNumber } = getWeekNumberFromDate(NOW);
    const week = await repository.getPersonalWeeklyTrainingPlan("acc-1", year, weekNumber);
    expect(week?.items.map((item) => [item.challengeId, item.sortOrder, item.targetBenchmark])).toEqual([
      ["pair", 0, null],
      ["solo", 1, 40],
    ]);
    await expect(service.setPersonalPlanBenchmark("acc-1", { challengeId: "solo", targetBenchmark: -1 })).rejects.toThrow(
      "Target benchmark must be a positive number.",
    );
  });

  it("builds group plans only from group and partner drills", async () => {
    await expect(
      service.publishGroupPlan("acc-1", { groupId: "g1", year: 2026, weekNumber: 24, title: "Week", challengeIds: ["solo"] }),
    ).rejects.toBeInstanceOf(DomainError);
    expect(await service.addDrillToGroupPlan("acc-1", "g1", "team")).toEqual({ planId: expect.stringMatching(/^tp_g1_/), alreadyPresent: false });
    expect(await service.addDrillToGroupPlan("acc-1", "g1", "team")).toMatchObject({ alreadyPresent: true });
    await expect(service.addDrillToGroupPlan("acc-1", "g1", "solo")).rejects.toThrow(
      "Individual drills cannot be added to a group plan.",
    );
  });

  it("awards the daily consistency bonus only on the first attempt of that day", async () => {
    const first = await service.recordResult(signedIn, recordInput("solo", { scorePrimary: 15 }));
    const second = await service.recordResult(signedIn, recordInput("solo", { scorePrimary: 10 }));

    // First attempt: 10 base + 5 daily + 25 PB = 40
    expect(first.pointsEarned).toBe(40);
    // Second attempt same day, lower score, below target: 10 base only
    expect(second.pointsEarned).toBe(10);
  });

  it("copies drills and targets from the most recent prior personal week", async () => {
    const { year, weekNumber } = getWeekNumberFromDate(NOW);
    const prevWeek = weekNumber - 1;
    await service.addDrillToPersonalPlan("acc-1", "solo", { year, weekNumber: prevWeek });
    await service.setPersonalPlanBenchmark("acc-1", {
      challengeId: "solo",
      targetBenchmark: 35,
      year,
      weekNumber: prevWeek,
    });
    await service.addDrillToPersonalPlan("acc-1", "pair", { year, weekNumber: prevWeek });

    const copied = await service.copyPreviousPersonalWeek("acc-1");
    expect(copied.copiedCount).toBe(2);

    const current = await repository.getPersonalWeeklyTrainingPlan("acc-1", year, weekNumber);
    expect(current?.items.map((i) => [i.challengeId, i.targetBenchmark])).toEqual([
      ["solo", 35],
      ["pair", null],
    ]);

    await expect(service.copyPreviousPersonalWeek("acc-2")).rejects.toThrow(
      "No previous training week found to copy.",
    );
    await expect(service.copyPreviousPersonalWeek(null)).rejects.toThrow(
      "You must be signed in to copy a training week.",
    );
  });

  it("refuses non-members from recording group results or spamming partners in another group", async () => {
    const outsider = { accountId: "acc-outsider", guestPlayerId: null };
    await expect(
      service.recordResult(outsider, recordInput("pair", { groupId: "g1", participantPlayerIds: ["p2"] })),
    ).rejects.toMatchObject({
      code: "NOT_ALLOWED",
      message: "You must be a member of this group to record group training results.",
    });
    expect(repository.state.trainingResults).toHaveLength(0);
    expect(repository.state.trainingParticipants).toHaveLength(0);
  });

  it("refuses group-scoped drills for non-members and ignores invalid planItemId", async () => {
    repository.state.challengeTemplates.push(
      challenge("group-only", "group", { scope: "group", groupId: "g1" }),
    );
    const outsider = { accountId: "acc-outsider", guestPlayerId: null };
    await expect(service.recordResult(outsider, recordInput("group-only"))).rejects.toMatchObject({
      code: "NOT_ALLOWED",
    });

    await service.recordResult(signedIn, recordInput("pair", { groupId: "g1", planItemId: "forged-item" }));
    expect(repository.state.trainingResults[0]?.planItemId).toBeNull();
  });

  it("refuses updateResult when challengeId does not match the stored attempt", async () => {
    const recorded = await service.recordResult(signedIn, recordInput("solo", { scorePrimary: 20 }));
    await expect(
      service.updateResult(signedIn, {
        resultId: recorded.resultId,
        challengeId: "pair",
        scorePrimary: 99,
      }),
    ).rejects.toMatchObject({
      code: "NOT_FOUND",
      message: "Couldn't update this attempt. It may have been removed.",
    });
    expect(repository.state.trainingResults[0]?.scorePrimary).toBe(20);
  });

  it("only allows responding to pending partner training requests once", async () => {
    await service.recordResult(signedIn, recordInput("pair", { groupId: "g1", participantPlayerIds: ["p2"] }));
    const partnerRow = repository.state.trainingParticipants.find((p) => p.role === "partner");
    expect(partnerRow).toBeDefined();

    await service.respondToPartnerRequest("acc-2", partnerRow!.id, "accepted");
    await expect(
      service.respondToPartnerRequest("acc-2", partnerRow!.id, "rejected"),
    ).rejects.toMatchObject({
      code: "NOT_FOUND",
      message: "Training request not found or already handled.",
    });
  });
});
