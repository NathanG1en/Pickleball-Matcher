import { z } from "zod";

/**
 * Classes of non-destructive workflow guardrail prompts that users can
 * permanently dismiss ("Don't ask me again") and re-enable in Prefs.
 * Destructive confirmations (End Session, Undo Round, Cancel Match, etc.)
 * are intentionally excluded.
 */
export const DISMISSIBLE_PROMPT_CLASSES = ["manual_edit", "synergy_notice"] as const;
export type DismissiblePromptClass = (typeof DISMISSIBLE_PROMPT_CLASSES)[number];

export const ONBOARDING_STATUSES = ["pending", "completed", "skipped"] as const;
export type OnboardingStatus = (typeof ONBOARDING_STATUSES)[number];

export const ONBOARDING_PAGE_KEYS = [
  "groups",
  "group-dashboard",
  "create-group",
  "session-new",
  "session-live",
  "profile",
  "training",
] as const;
export type OnboardingPageKey = (typeof ONBOARDING_PAGE_KEYS)[number];

export const uiPreferencesSchema = z.object({
  dismissedPrompts: z.array(z.enum(DISMISSIBLE_PROMPT_CLASSES)).optional(),
  confirmMatchups: z.boolean().optional(),
  showFirstServer: z.boolean().optional(),
  onboardingStatus: z.enum(ONBOARDING_STATUSES).optional(),
  seenOnboardingPages: z.array(z.enum(ONBOARDING_PAGE_KEYS)).optional(),
  seenRecapYears: z.array(z.number().int()).optional(),
  openedRecapYears: z.array(z.number().int()).optional(),
});

export type UiPreferences = z.infer<typeof uiPreferencesSchema>;

export interface ResolvedUiPreferences {
  readonly dismissedPrompts: readonly DismissiblePromptClass[];
  readonly confirmMatchups: boolean;
  readonly showFirstServer: boolean;
  readonly onboardingStatus: OnboardingStatus;
  readonly seenOnboardingPages: readonly OnboardingPageKey[];
  readonly seenRecapYears: readonly number[];
  readonly openedRecapYears: readonly number[];
}

export const uiPreferencesPatchSchema = z.object({
  dismissPrompt: z.enum(DISMISSIBLE_PROMPT_CLASSES).optional(),
  restorePrompt: z.enum(DISMISSIBLE_PROMPT_CLASSES).optional(),
  confirmMatchups: z.boolean().optional(),
  showFirstServer: z.boolean().optional(),
  onboardingStatus: z.enum(ONBOARDING_STATUSES).optional(),
  markOnboardingPageSeen: z.enum(ONBOARDING_PAGE_KEYS).optional(),
  resetOnboardingPages: z.boolean().optional(),
  markRecapYearSeen: z.number().int().optional(),
  markRecapYearOpened: z.number().int().optional(),
});

export type UiPreferencesPatch = z.infer<typeof uiPreferencesPatchSchema>;

export const DEFAULT_UI_PREFERENCES: ResolvedUiPreferences = {
  dismissedPrompts: [],
  confirmMatchups: false,
  showFirstServer: true,
  onboardingStatus: "completed",
  seenOnboardingPages: [],
  seenRecapYears: [],
  openedRecapYears: [],
};

function safeJsonParse(raw: string): unknown {
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export function parseUiPreferences(raw: unknown): ResolvedUiPreferences {
  const input = typeof raw === "string" ? safeJsonParse(raw) : raw;
  const parsed = uiPreferencesSchema.safeParse(input);
  if (!parsed.success) return { ...DEFAULT_UI_PREFERENCES };
  return {
    dismissedPrompts: [...new Set(parsed.data.dismissedPrompts ?? [])],
    confirmMatchups: parsed.data.confirmMatchups ?? DEFAULT_UI_PREFERENCES.confirmMatchups,
    showFirstServer: parsed.data.showFirstServer ?? DEFAULT_UI_PREFERENCES.showFirstServer,
    onboardingStatus: parsed.data.onboardingStatus ?? DEFAULT_UI_PREFERENCES.onboardingStatus,
    seenOnboardingPages: [...new Set(parsed.data.seenOnboardingPages ?? [])],
    seenRecapYears: [...new Set(parsed.data.seenRecapYears ?? [])],
    openedRecapYears: [...new Set(parsed.data.openedRecapYears ?? [])],
  };
}

export function mergeUiPreferences(
  current: ResolvedUiPreferences,
  patch: UiPreferencesPatch,
): ResolvedUiPreferences {
  const prompts = new Set<DismissiblePromptClass>(current.dismissedPrompts);
  if (patch.dismissPrompt) prompts.add(patch.dismissPrompt);
  if (patch.restorePrompt) prompts.delete(patch.restorePrompt);

  const seenPages = patch.resetOnboardingPages
    ? new Set<OnboardingPageKey>()
    : new Set<OnboardingPageKey>(current.seenOnboardingPages);
  if (patch.markOnboardingPageSeen) seenPages.add(patch.markOnboardingPageSeen);

  const seenRecapYears = new Set<number>(current.seenRecapYears);
  if (patch.markRecapYearSeen !== undefined) seenRecapYears.add(patch.markRecapYearSeen);
  const openedRecapYears = new Set<number>(current.openedRecapYears);
  if (patch.markRecapYearOpened !== undefined) {
    openedRecapYears.add(patch.markRecapYearOpened);
    seenRecapYears.add(patch.markRecapYearOpened);
  }

  return {
    dismissedPrompts: [...prompts],
    confirmMatchups: patch.confirmMatchups ?? current.confirmMatchups,
    showFirstServer: patch.showFirstServer ?? current.showFirstServer,
    onboardingStatus: patch.onboardingStatus ?? current.onboardingStatus,
    seenOnboardingPages: [...seenPages],
    seenRecapYears: [...seenRecapYears],
    openedRecapYears: [...openedRecapYears],
  };
}

export function hasSeenRecapYear(
  prefs: Pick<ResolvedUiPreferences, "seenRecapYears"> | null | undefined,
  year: number,
): boolean {
  return prefs?.seenRecapYears?.includes(year) ?? false;
}

export function hasOpenedRecapYear(
  prefs: Pick<ResolvedUiPreferences, "openedRecapYears"> | null | undefined,
  year: number,
): boolean {
  return prefs?.openedRecapYears.includes(year) ?? false;
}

export function isPromptDismissed(
  prefs: Pick<ResolvedUiPreferences, "dismissedPrompts">,
  promptClass: DismissiblePromptClass,
): boolean {
  return prefs.dismissedPrompts.includes(promptClass);
}
