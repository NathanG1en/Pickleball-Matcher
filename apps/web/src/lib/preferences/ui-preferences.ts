export {
  DISMISSIBLE_PROMPT_CLASSES,
  ONBOARDING_STATUSES,
  ONBOARDING_PAGE_KEYS,
  uiPreferencesSchema,
  uiPreferencesPatchSchema,
  DEFAULT_UI_PREFERENCES,
  parseUiPreferences,
  mergeUiPreferences,
  hasSeenRecapYear,
  hasOpenedRecapYear,
  isPromptDismissed,
} from "@relly/core/preferences/ui-preferences";
export type {
  DismissiblePromptClass,
  OnboardingStatus,
  OnboardingPageKey,
  UiPreferences,
  ResolvedUiPreferences,
  UiPreferencesPatch,
} from "@relly/core/preferences/ui-preferences";

import {
  DEFAULT_UI_PREFERENCES,
  parseUiPreferences,
  type ResolvedUiPreferences,
} from "@relly/core/preferences/ui-preferences";

const LOCAL_UI_PREFS_KEY = "pickleball_ui_preferences_v1";
const LEGACY_SKIP_UNLOCK_KEY = "pickleball_skip_unlock_manual_edit";
const LEGACY_SKIP_CONFIRM_KEY = "pickleball_skip_confirm_manual_lineup";

/** Reads cached/guest UI preferences from localStorage (migrating any legacy keys). */
export function readLocalUiPreferences(): ResolvedUiPreferences | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(LOCAL_UI_PREFS_KEY);
    if (raw) return parseUiPreferences(raw);

    const skipUnlock = window.localStorage.getItem(LEGACY_SKIP_UNLOCK_KEY) === "true";
    const skipConfirm = window.localStorage.getItem(LEGACY_SKIP_CONFIRM_KEY) === "true";
    if (skipUnlock || skipConfirm) {
      return {
        ...DEFAULT_UI_PREFERENCES,
        dismissedPrompts: ["manual_edit"],
      };
    }
    return null;
  } catch {
    return null;
  }
}

export function writeLocalUiPreferences(prefs: ResolvedUiPreferences): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(LOCAL_UI_PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // localStorage unavailable
  }
}
