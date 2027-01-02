import { z } from "zod";

export const challengeTrackingFormatSchema = z.enum([
  "highest_score",
  "accuracy",
  "wins",
  "completion",
  "timed",
]);

export const challengeParticipantFormatSchema = z.enum([
  "individual",
  "partner",
  "group",
]);

export const challengeSkillCategorySchema = z.enum([
  "dinking",
  "third_shot",
  "serving",
  "volleys",
  "resets",
  "conditioning",
  "strategy",
]);

const practiceDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Invalid date format (expected YYYY-MM-DD)")
  .refine((val) => {
    const [y, m, d] = val.split("-").map(Number);
    const parsed = new Date(Date.UTC(y!, m! - 1, d!));
    if (
      Number.isNaN(parsed.getTime()) ||
      parsed.getUTCFullYear() !== y ||
      parsed.getUTCMonth() !== m! - 1 ||
      parsed.getUTCDate() !== d
    ) {
      return false;
    }
    // Allow up to 1 day ahead of UTC to accommodate all client timezones
    const maxAllowed = new Date();
    maxAllowed.setUTCDate(maxAllowed.getUTCDate() + 1);
    maxAllowed.setUTCHours(23, 59, 59, 999);
    return parsed <= maxAllowed;
  }, "Practice date cannot be in the future");

const MAX_TRAINING_SCORE = 100_000;

export const recordTrainingResultSchema = z
  .object({
    challengeId: z.string().min(1, "Challenge is required"),
    groupId: z.string().nullable().optional(),
    planItemId: z.string().nullable().optional(),
    scorePrimary: z.number().max(MAX_TRAINING_SCORE, "Score is too large"),
    scoreSecondary: z.number().max(MAX_TRAINING_SCORE, "Total attempts is too large").nullable().optional(),
    partnerScorePrimary: z.number().max(MAX_TRAINING_SCORE, "Partner score is too large").nullable().optional(),
    partnerScoreSecondary: z.number().max(MAX_TRAINING_SCORE, "Partner total attempts is too large").nullable().optional(),
    completed: z.boolean().default(true),
    notes: z.string().trim().max(500, "Notes cannot exceed 500 characters").nullable().optional(),
    participantPlayerIds: z.array(z.string().min(1)).max(20, "Too many partners selected").default([]),
    practiceDate: practiceDateSchema.optional(),
    clientSubmissionToken: z.string().max(128).optional(),
  })
  .superRefine((data, ctx) => {
    if (data.scorePrimary < 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Score cannot be negative",
        path: ["scorePrimary"],
      });
    }
    if (data.scoreSecondary !== undefined && data.scoreSecondary !== null) {
      if (data.scoreSecondary <= 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "Total attempts must be greater than zero",
          path: ["scoreSecondary"],
        });
      } else if (data.scorePrimary > data.scoreSecondary) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "Successful shots cannot exceed total attempts",
          path: ["scorePrimary"],
        });
      }
    }
    if (data.partnerScorePrimary !== undefined && data.partnerScorePrimary !== null) {
      if (data.partnerScorePrimary < 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "Partner score cannot be negative",
          path: ["partnerScorePrimary"],
        });
      }
    }
    if (data.partnerScoreSecondary !== undefined && data.partnerScoreSecondary !== null) {
      if (data.partnerScoreSecondary <= 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "Partner total attempts must be greater than zero",
          path: ["partnerScoreSecondary"],
        });
      } else if ((data.partnerScorePrimary ?? 0) > data.partnerScoreSecondary) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "Partner successful shots cannot exceed total attempts",
          path: ["partnerScorePrimary"],
        });
      }
    }
  });

export const updateTrainingResultSchema = z
  .object({
    resultId: z.string().min(1, "Result ID is required"),
    challengeId: z.string().min(1, "Challenge is required"),
    groupId: z.string().nullable().optional(),
    scorePrimary: z.number().max(MAX_TRAINING_SCORE, "Score is too large"),
    scoreSecondary: z.number().max(MAX_TRAINING_SCORE, "Total attempts is too large").nullable().optional(),
    notes: z.string().trim().max(500, "Notes cannot exceed 500 characters").nullable().optional(),
    practiceDate: practiceDateSchema.optional(),
  })
  .superRefine((data, ctx) => {
    if (data.scorePrimary < 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Score cannot be negative",
        path: ["scorePrimary"],
      });
    }
    if (data.scoreSecondary !== undefined && data.scoreSecondary !== null) {
      if (data.scoreSecondary <= 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "Total attempts must be greater than zero",
          path: ["scoreSecondary"],
        });
      } else if (data.scorePrimary > data.scoreSecondary) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "Successful shots cannot exceed total attempts",
          path: ["scorePrimary"],
        });
      }
    }
  });

export const respondPartnerTrainingRequestSchema = z.object({
  participantId: z.string().min(1, "Request ID is required"),
  decision: z.enum(["accepted", "rejected"]),
});

const targetBenchmarkEntrySchema = z
  .union([z.number(), z.string()])
  .transform((val) => {
    if (typeof val === "number") return Number.isFinite(val) ? val : null;
    const trimmed = val.trim();
    if (!trimmed) return null;
    const num = Number(trimmed);
    return Number.isFinite(num) ? num : null;
  })
  .refine(
    (val) => val === null || (val >= 0 && val <= MAX_TRAINING_SCORE),
    "Target benchmark must be between 0 and 100,000",
  )
  .nullable()
  .optional();

const customGoalsSchema = z
  .record(z.string().max(100), z.string().trim().max(300, "Custom goal cannot exceed 300 characters"))
  .optional();

export const weekOverrideSchema = z
  .object({
    year: z.number().int().min(2020).max(2100).optional(),
    weekNumber: z.number().int().min(1).max(53).optional(),
  })
  .optional();

export const deleteTrainingResultSchema = z.object({
  resultId: z.string().min(1, "Result ID is required"),
  challengeId: z.string().min(1, "Challenge is required"),
  groupId: z.string().nullable().optional(),
});

export const mutatePersonalPlanDrillSchema = z.object({
  challengeId: z.string().min(1, "Challenge ID is required"),
  weekOverride: weekOverrideSchema,
});

export const updatePersonalPlanItemBenchmarkSchema = z.object({
  challengeId: z.string().min(1, "Challenge ID is required"),
  targetBenchmark: z
    .number()
    .finite("Target benchmark must be a valid number")
    .min(0, "Target benchmark must be a positive number.")
    .max(MAX_TRAINING_SCORE, "Target benchmark is too large")
    .nullable(),
  year: z.number().int().min(2020).max(2100).optional(),
  weekNumber: z.number().int().min(1).max(53).optional(),
});

export const addDrillToGroupPlanSchema = z.object({
  groupId: z.string().min(1, "Group ID is required"),
  challengeId: z.string().min(1, "Challenge ID is required"),
});

export const publishWeeklyPlanSchema = z.object({
  groupId: z.string().min(1, "Group ID is required"),
  year: z.number().int().min(2020).max(2100),
  weekNumber: z.number().int().min(1).max(53),
  title: z.string().trim().min(1, "Plan title is required").max(100, "Title is too long"),
  focusNotes: z.string().trim().max(500).nullable().optional(),
  challengeIds: z.array(z.string().min(1)).min(1, "Select at least 1 challenge").max(6, "Maximum 6 challenges per week"),
  customGoals: customGoalsSchema,
  targetBenchmarks: z.record(z.string().max(100), targetBenchmarkEntrySchema).optional(),
});

export const personalWeeklyPlanSchema = z.object({
  year: z.number().int().min(2020).max(2100),
  weekNumber: z.number().int().min(1).max(53),
  title: z.string().trim().min(1, "Plan title is required").max(100, "Title is too long"),
  focusNotes: z.string().trim().max(500).nullable().optional(),
  challengeIds: z.array(z.string().min(1)).min(1, "Select at least 1 challenge").max(6, "Maximum 6 challenges per week"),
  customGoals: customGoalsSchema,
  targetBenchmarks: z.record(z.string().max(100), targetBenchmarkEntrySchema).optional(),
});
