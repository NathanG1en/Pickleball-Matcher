/** Domain types (#290, re-exported from types.ts): Drills, training plans and results */
import type { PlayerSkillLevel } from "./identity-types";

export type ChallengeTrackingFormat =
  | "highest_score"
  | "accuracy"
  | "wins"
  | "completion"
  | "timed";

export type ChallengeParticipantFormat = "individual" | "partner" | "group";

export type ChallengeSkillCategory =
  | "dinking"
  | "third_shot"
  | "serving"
  | "volleys"
  | "resets"
  | "conditioning"
  | "strategy";

export type ChallengeSkillLevel = PlayerSkillLevel;

export interface ChallengeTemplateRecord {
  readonly id: string;
  readonly scope: "system" | "group";
  readonly groupId?: string | null;
  readonly title: string;
  readonly slug: string;
  readonly description: string;
  readonly instructions: string;
  readonly skillCategory: ChallengeSkillCategory;
  readonly skillLevels?: readonly ChallengeSkillLevel[];
  readonly participantFormat: ChallengeParticipantFormat;
  readonly trackingFormat: ChallengeTrackingFormat;
  readonly scoreUnit: string;
  readonly higherIsBetter: boolean;
  readonly defaultTargetGoal?: number | null;
  readonly recommendedDurationMinutes?: number | null;
  readonly videoUrl?: string | null;
  readonly isActive: boolean;
  readonly createdAt: Date;
  readonly updatedAt: Date;
}

export interface GroupTrainingPlanRecord {
  readonly id: string;
  readonly groupId: string;
  readonly year: number;
  readonly weekNumber: number;
  readonly title: string;
  readonly focusNotes?: string | null;
  readonly status: "draft" | "published" | "archived";
  readonly publishedAt?: Date | null;
  readonly createdByAccountId?: string | null;
  readonly createdAt: Date;
  readonly updatedAt: Date;
}

export interface GroupTrainingPlanItemRecord {
  readonly id: string;
  readonly planId: string;
  readonly challengeId: string;
  readonly customGoalDescription?: string | null;
  readonly targetBenchmark?: number | null;
  readonly sortOrder: number;
  readonly challenge?: ChallengeTemplateRecord;
}

export interface PersonalTrainingPlanRecord {
  readonly id: string;
  readonly accountId: string;
  readonly year: number;
  readonly weekNumber: number;
  readonly title: string;
  readonly focusNotes?: string | null;
  readonly status: "active" | "completed" | "archived";
  readonly createdAt: Date;
  readonly updatedAt: Date;
}

export interface PersonalTrainingPlanItemRecord {
  readonly id: string;
  readonly planId: string;
  readonly challengeId: string;
  readonly customGoalDescription?: string | null;
  readonly targetBenchmark?: number | null;
  readonly sortOrder: number;
  readonly challenge?: ChallengeTemplateRecord;
}

export interface TrainingResultRecord {
  readonly id: string;
  readonly accountId?: string | null;
  readonly groupId?: string | null;
  readonly planItemId?: string | null;
  readonly challengeId: string;
  readonly loggedByPlayerId?: string | null;
  readonly scorePrimary: number;
  readonly scoreSecondary?: number | null;
  readonly metricValue: number;
  readonly completed: boolean;
  readonly notes?: string | null;
  readonly recordedAt: Date;
  readonly version: number;
  readonly participants?: readonly TrainingResultParticipantRecord[];
}

export type PartnerTrainingRequestStatus = "pending" | "accepted" | "rejected";

export interface TrainingResultParticipantRecord {
  readonly id: string;
  readonly resultId: string;
  readonly playerId?: string | null;
  readonly accountId?: string | null;
  readonly role: "primary" | "partner" | "opponent" | "feeder" | "group_member";
  readonly status?: PartnerTrainingRequestStatus;
  readonly scorePrimary?: number | null;
  readonly scoreSecondary?: number | null;
  readonly metricValue?: number | null;
  readonly playerName?: string;
  readonly playerUsername?: string;
}

export interface PartnerTrainingRequest {
  readonly participantId: string;
  readonly resultId: string;
  readonly challengeId: string;
  readonly challengeTitle: string;
  readonly trackingFormat: ChallengeTrackingFormat;
  readonly scoreUnit: string;
  readonly recordedByName: string;
  readonly recordedByUsername?: string | null;
  readonly recorderScorePrimary: number;
  readonly recorderScoreSecondary?: number | null;
  readonly recorderMetricValue: number;
  readonly partnerScorePrimary: number;
  readonly partnerScoreSecondary?: number | null;
  readonly partnerMetricValue: number;
  readonly notes?: string | null;
  readonly recordedAt: Date;
}

export interface TrainingProgressSummary {
  readonly totalCompleted: number;
  readonly personalBestsCount: number;
  readonly totalImprovementPoints: number;
  readonly currentStreakDays: number;
  readonly currentStreakWeeks: number;
  readonly totalDaysPracticed: number;
}
