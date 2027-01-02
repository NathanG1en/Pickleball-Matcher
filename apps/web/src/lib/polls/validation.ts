import { z } from "zod";

import { isExpoPushToken, isPushServiceEndpoint } from "./push-endpoint";

const SAFE_MAP_PROTOCOLS = new Set(["http:", "https:"]);

function isValidTimeZone(value: string): boolean {
  try {
    new Intl.DateTimeFormat(undefined, { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

export const optionalTimeZoneSchema = z
  .string()
  .trim()
  .min(1, "Time zone cannot be empty.")
  .max(100, "Time zone is too long.")
  .refine(isValidTimeZone, { message: "Invalid time zone." })
  .optional();

export function normalizeMapUrl(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (!SAFE_MAP_PROTOCOLS.has(parsed.protocol)) {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

export const pollOptionInputSchema = z
  .object({
    courtName: z
      .string()
      .trim()
      .min(1, "Court name is required.")
      .max(120, "Court name must be 120 characters or fewer."),
    address: z
      .string()
      .trim()
      .max(240, "Address must be 240 characters or fewer.")
      .optional()
      .nullable()
      .transform((value) => (value && value.length > 0 ? value : null)),
    latitude: z
      .number()
      .finite()
      .min(-90, "Latitude must be between -90 and 90.")
      .max(90, "Latitude must be between -90 and 90.")
      .optional()
      .nullable()
      .transform((value) => (typeof value === "number" ? value : null)),
    longitude: z
      .number()
      .finite()
      .min(-180, "Longitude must be between -180 and 180.")
      .max(180, "Longitude must be between -180 and 180.")
      .optional()
      .nullable()
      .transform((value) => (typeof value === "number" ? value : null)),
    mapUrl: z
      .string()
      .trim()
      .max(500, "Map link is too long.")
      .optional()
      .nullable()
      .transform((value) => {
        if (!value) return null;
        return value;
      })
      .refine((value) => value === null || normalizeMapUrl(value) !== null, {
        message: "Map link must be a valid http or https URL.",
      })
      .transform((value) => (value ? normalizeMapUrl(value) : null)),
    playAt: z
      .string()
      .datetime({ offset: true, message: "Slot date and time must include timezone info." })
      .optional()
      .nullable()
      .transform((value) => value ?? null),
  })
  .superRefine((data, ctx) => {
    const hasLat = data.latitude !== null;
    const hasLng = data.longitude !== null;
    if (hasLat !== hasLng) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["latitude"],
        message: "Both latitude and longitude must be provided together.",
      });
    }
  });

export const createCourtPollInputSchema = z
  .object({
    groupId: z.string().trim().min(1, "Group ID is required."),
    pollType: z.enum(["vote", "open_signup"]).optional().default("vote"),
    title: z
      .string()
      .trim()
      .max(120, "Poll title must be 120 characters or fewer.")
      .optional()
      .nullable()
      .transform((value) => (value && value.length > 0 ? value : null)),
    playAt: z
      .string()
      .datetime({ offset: true, message: "Play date and time must include timezone info." })
      .optional(),
    votingDeadline: z
      .string()
      .datetime({ offset: true, message: "Voting deadline must include timezone info." })
      .optional(),
    options: z
      .array(pollOptionInputSchema)
      .min(1, "Add at least one court option.")
      .max(12, "Polls support up to 12 court options."),
    audienceAccountIds: z
      .array(z.string().trim().min(1))
      .min(1, "Select at least one eligible player.")
      .optional(),
    publishImmediately: z.boolean().optional().default(false),
    timeZone: optionalTimeZoneSchema,
  })
  .superRefine((data, ctx) => {
    if (data.pollType === "open_signup") {
      const hasSlotTimes = data.options.every((opt) => Boolean(opt.playAt || data.playAt));
      if (!hasSlotTimes) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["options"],
          message: "Each court slot needs a date and time.",
        });
      }
      return;
    }

    if (data.options.length < 2) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["options"],
        message: "Add at least two court options.",
      });
    }
    if (!data.playAt) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["playAt"],
        message: "Play date and time is required.",
      });
      return;
    }
    if (!data.votingDeadline) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["votingDeadline"],
        message: "Voting deadline is required.",
      });
      return;
    }
    const playAtDate = new Date(data.playAt);
    const deadlineDate = new Date(data.votingDeadline);
    if (Number.isNaN(playAtDate.getTime())) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["playAt"],
        message: "Play date and time is invalid.",
      });
      return;
    }
    if (Number.isNaN(deadlineDate.getTime())) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["votingDeadline"],
        message: "Voting deadline is invalid.",
      });
      return;
    }
    if (deadlineDate.getTime() >= playAtDate.getTime()) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["votingDeadline"],
        message: "Voting deadline must be before play starts.",
      });
    }
  });

export const submitPollResponseInputSchema = z
  .object({
    cantMakeIt: z.boolean(),
    selectedOptionIds: z.array(z.string().trim().min(1)).default([]),
  })
  .superRefine((data, ctx) => {
    const uniqueIds = new Set(data.selectedOptionIds);
    if (uniqueIds.size !== data.selectedOptionIds.length) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["selectedOptionIds"],
        message: "Duplicate court selections are not allowed.",
      });
    }
    if (data.cantMakeIt && data.selectedOptionIds.length > 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["selectedOptionIds"],
        message: "Can't make it cannot be combined with court selections.",
      });
    }
    if (!data.cantMakeIt && data.selectedOptionIds.length === 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["selectedOptionIds"],
        message: "Select at least one court or choose Can't make it.",
      });
    }
  });

export const confirmPollInputSchema = z.object({
  confirmedOptionId: z.string().trim().min(1, "Pick a court to confirm."),
  notify: z.boolean().optional().default(true),
  playAt: z
    .string()
    .datetime({ offset: true, message: "Play date and time must include timezone info." })
    .optional(),
  timeZone: optionalTimeZoneSchema,
});

export const addPollOptionInputSchema = pollOptionInputSchema;

export const suggestPollTimeInputSchema = z.object({
  playAt: z
    .string()
    .datetime({ offset: true, message: "Suggested date and time must include timezone info." }),
  timeZone: optionalTimeZoneSchema,
});

export const pushSubscriptionInputSchema = z.object({
  endpoint: z.string().url("Push subscription endpoint must be a valid URL.").max(2048)
    .refine(isPushServiceEndpoint, "This browser's push service isn't supported."),
  keys: z.object({
    p256dh: z.string().trim().min(1, "Missing p256dh key.").max(512),
    auth: z.string().trim().min(1, "Missing auth key.").max(512),
  }),
  deviceLabel: z.string().trim().max(120).optional().nullable(),
});

export const deletePushSubscriptionInputSchema = z.object({
  endpoint: z.string().url("Push subscription endpoint must be a valid URL.").max(2048).optional(),
});

const expoPushTokenSchema = z.string().trim().refine(isExpoPushToken, "That isn't a push token from the app.");

/** One install of the mobile app (#354). */
export const expoPushTokenInputSchema = z.object({
  token: expoPushTokenSchema,
  deviceId: z.string().trim().regex(/^[\w-]{16,64}$/, "Invalid device ID."),
  deviceLabel: z.string().trim().max(120).optional().nullable(),
});

export const deleteExpoPushTokenInputSchema = z.object({ token: expoPushTokenSchema });

export const pollNotificationPreferencesSchema = z.object({
  notifyNewCourtProposals: z.boolean(),
  notifyPollVotes: z.boolean(),
  notifyNewTimeProposals: z.boolean(),
  groupId: z.string().trim().min(1).max(120).optional(),
  pollId: z.string().trim().min(1).max(120).optional(),
});

export type CreateCourtPollInput = z.infer<typeof createCourtPollInputSchema>;
export type SubmitPollResponseInput = z.infer<typeof submitPollResponseInputSchema>;
export type ConfirmPollInput = z.infer<typeof confirmPollInputSchema>;
export type PushSubscriptionInput = z.infer<typeof pushSubscriptionInputSchema>;
