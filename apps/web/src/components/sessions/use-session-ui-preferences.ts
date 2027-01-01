"use client";

import { useState, useSyncExternalStore } from "react";

import { updateUiPreferencesAction } from "@/app/actions/player-account";
import {
  groupDisplayPreferenceFallback,
  readGroupDisplayPreference,
  subscribeGroupDisplayPreference,
  writeGroupDisplayPreference,
  type GroupDisplayPreference,
} from "@/lib/preferences/group-display-preferences";
import {
  DEFAULT_UI_PREFERENCES,
  isPromptDismissed,
  mergeUiPreferences,
  readLocalUiPreferences,
  writeLocalUiPreferences,
  type ResolvedUiPreferences,
  type UiPreferencesPatch,
} from "@/lib/preferences/ui-preferences";

export interface SessionUiPreferences {
  /** Ask for confirmation before a round starts. */
  readonly confirmMatchups: boolean;
  /** Show which team serves first on lineups and scorecards. */
  readonly showFirstServer: boolean;
  /** Skip the prompts before Manual Edit and custom lineups. */
  readonly skipManualEditPrompts: boolean;
  readonly setConfirmMatchups: (enabled: boolean) => void;
  readonly setShowFirstServer: (enabled: boolean) => void;
  /** True turns the manual edit prompts back on. */
  readonly setManualEditPrompts: (enabled: boolean) => void;
}

function useGroupDisplayPreference(preference: GroupDisplayPreference, groupId: string): boolean {
  return useSyncExternalStore(
    (callback) => subscribeGroupDisplayPreference(preference, groupId, callback),
    () => readGroupDisplayPreference(preference, groupId),
    () => groupDisplayPreferenceFallback(preference),
  );
}

/**
 * The organizer's session display preferences. A signed-in organizer's come from their account
 * (`initialUiPreferences`) and are saved back to it; otherwise they live in this browser, with the
 * two display toggles kept per group. Every change is also mirrored into the browser's copy.
 */
export function useSessionUiPreferences(
  groupId: string,
  initialUiPreferences: ResolvedUiPreferences | null,
): SessionUiPreferences {
  const [accountUiPreferences, setAccountUiPreferences] = useState<ResolvedUiPreferences | null>(
    initialUiPreferences,
  );
  const [guestUiPreferences, setGuestUiPreferences] = useState<ResolvedUiPreferences>(
    () => readLocalUiPreferences() ?? DEFAULT_UI_PREFERENCES,
  );
  const localConfirmMatchups = useGroupDisplayPreference("confirmMatchups", groupId);
  const localShowFirstServer = useGroupDisplayPreference("showFirstServer", groupId);

  const applyUiPreferencesPatch = (patch: UiPreferencesPatch) => {
    const base = accountUiPreferences ?? guestUiPreferences;
    const next = mergeUiPreferences(base, patch);
    if (accountUiPreferences) {
      setAccountUiPreferences(next);
    } else {
      setGuestUiPreferences(next);
    }
    writeLocalUiPreferences(next);
    if (patch.confirmMatchups !== undefined) {
      writeGroupDisplayPreference("confirmMatchups", groupId, patch.confirmMatchups);
    }
    if (patch.showFirstServer !== undefined) {
      writeGroupDisplayPreference("showFirstServer", groupId, patch.showFirstServer);
    }
    if (accountUiPreferences) {
      void updateUiPreferencesAction(patch);
    }
  };

  return {
    confirmMatchups: accountUiPreferences ? accountUiPreferences.confirmMatchups : localConfirmMatchups,
    showFirstServer: accountUiPreferences ? accountUiPreferences.showFirstServer : localShowFirstServer,
    skipManualEditPrompts: isPromptDismissed(accountUiPreferences ?? guestUiPreferences, "manual_edit"),
    setConfirmMatchups: (enabled) => applyUiPreferencesPatch({ confirmMatchups: enabled }),
    setShowFirstServer: (enabled) => applyUiPreferencesPatch({ showFirstServer: enabled }),
    setManualEditPrompts: (enabled) =>
      applyUiPreferencesPatch(enabled ? { restorePrompt: "manual_edit" } : { dismissPrompt: "manual_edit" }),
  };
}
