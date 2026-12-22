"use client";

import React from "react";

export interface SessionPreferencesTabProps {
  readonly confirmMatchups: boolean;
  readonly showFirstServer: boolean;
  readonly skipManualEditPrompts: boolean;
  readonly onConfirmMatchupsChange: (enabled: boolean) => void;
  readonly onShowFirstServerChange: (enabled: boolean) => void;
  readonly onManualEditPromptsChange: (enabled: boolean) => void;
}

/** The Prefs tab: the organizer's matchup confirmation, first server and manual edit prompt toggles. */
export function SessionPreferencesTab({
  confirmMatchups,
  showFirstServer,
  skipManualEditPrompts,
  onConfirmMatchupsChange,
  onShowFirstServerChange,
  onManualEditPromptsChange,
}: SessionPreferencesTabProps) {
  return (
    <div
      role="tabpanel"
      id="tabpanel-preferences"
      aria-labelledby="tab-preferences"
      className="divide-y divide-divider"
    >
      <div className="py-3.5 first:pt-0 flex items-start justify-between gap-4">
        <div className="space-y-1">
          <label
            htmlFor="matchup-confirmation-toggle-pref"
            className="text-base font-black text-black block cursor-pointer"
          >
            Matchup Confirmation
          </label>
          <p className="text-xs font-semibold text-neutral-600">
            Require confirmation before starting rounds. When disabled, hitting Start immediately locks in lineups without extra confirmation prompts.
          </p>
        </div>
        <label className="relative inline-flex items-center cursor-pointer shrink-0 mt-0.5">
          <input
            id="matchup-confirmation-toggle-pref"
            type="checkbox"
            checked={confirmMatchups}
            onChange={(e) => onConfirmMatchupsChange(e.target.checked)}
            data-testid="confirm-matchups-toggle-pref"
            className="sr-only peer"
          />
          <div className="w-11 h-6 bg-neutral-300 peer-focus:outline-none peer-focus-visible:ring-3 peer-focus-visible:ring-accent rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-black after:border after:rounded-full after:h-5 after:w-5 after:transition-[transform,background-color,box-shadow,border-color,color,opacity] peer-checked:bg-black" />
        </label>
      </div>
      <div className="py-3.5 flex items-start justify-between gap-4">
        <div className="space-y-1">
          <label
            htmlFor="show-first-server-toggle-pref"
            className="text-base font-black text-black block cursor-pointer"
          >
            First Server Indicator
          </label>
          <p className="text-xs font-semibold text-neutral-600">
            Show which team serves first on proposed matchups and active scorecards. When turned off, the Serves first label is hidden.
          </p>
        </div>
        <label className="relative inline-flex items-center cursor-pointer shrink-0 mt-0.5">
          <input
            id="show-first-server-toggle-pref"
            type="checkbox"
            checked={showFirstServer}
            onChange={(e) => onShowFirstServerChange(e.target.checked)}
            data-testid="show-first-server-toggle"
            className="sr-only peer"
          />
          <div className="w-11 h-6 bg-neutral-300 peer-focus:outline-none peer-focus-visible:ring-3 peer-focus-visible:ring-accent rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-black after:border after:rounded-full after:h-5 after:w-5 after:transition-[transform,background-color,box-shadow,border-color,color,opacity] peer-checked:bg-black" />
        </label>
      </div>
      <div className="py-3.5 flex items-start justify-between gap-4">
        <div className="space-y-1">
          <label
            htmlFor="manual-edit-prompts-toggle-pref"
            className="text-base font-black text-black block cursor-pointer"
          >
            Manual Edit Prompts
          </label>
          <p className="text-xs font-semibold text-neutral-600">
            Ask before unlocking Manual Edit or starting a custom lineup. Turn off to swap players and start custom lineups without extra prompts.
          </p>
        </div>
        <label className="relative inline-flex items-center cursor-pointer shrink-0 mt-0.5">
          <input
            id="manual-edit-prompts-toggle-pref"
            type="checkbox"
            checked={!skipManualEditPrompts}
            onChange={(e) => onManualEditPromptsChange(e.target.checked)}
            data-testid="manual-edit-prompts-toggle"
            className="sr-only peer"
          />
          <div className="w-11 h-6 bg-neutral-300 peer-focus:outline-none peer-focus-visible:ring-3 peer-focus-visible:ring-accent rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-black after:border after:rounded-full after:h-5 after:w-5 after:transition-[transform,background-color,box-shadow,border-color,color,opacity] peer-checked:bg-black" />
        </label>
      </div>
    </div>
  );
}
