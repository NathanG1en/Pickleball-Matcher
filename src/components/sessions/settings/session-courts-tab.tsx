"use client";

import React from "react";
import { CourtCountStepper, CourtPresetList, CourtSizeRows } from "@/components/sessions/session-summary-parts";
import type { CourtChoice } from "@/lib/matchmaking/court-rebalance";
import { maxCourtsFor } from "@/lib/sessions/court-config";

export interface SessionCourtsTabProps {
  readonly isPending: boolean;
  readonly isCourtConfigPending: boolean;
  readonly presentCount: number;
  readonly courtCount: number;
  readonly courtPlayerCounts: (2 | 3 | 4)[];
  readonly choices: CourtChoice[];
  readonly isChoiceCurrent: (choice: CourtChoice) => boolean;
  readonly onApplyChoice: (choice: CourtChoice) => void;
  readonly onDecrease: () => void;
  readonly onIncrease: () => void;
  readonly onCourtSizeChange: (index: number, size: 2 | 3 | 4) => void;
}

/** The Courts tab: presets, the active court count and each court's size. */
export function SessionCourtsTab({
  isPending,
  isCourtConfigPending,
  presentCount,
  courtCount,
  courtPlayerCounts,
  choices,
  isChoiceCurrent,
  onApplyChoice,
  onDecrease,
  onIncrease,
  onCourtSizeChange,
}: SessionCourtsTabProps) {
  return (
    <div
      role="tabpanel"
      id="tabpanel-court-config"
      aria-labelledby="tab-court-config"
      className="space-y-4"
    >
      {/* Quick Presets */}
      {choices.length > 0 && (
        <div className="space-y-2">
          <span className="font-display text-base sm:text-lg font-black uppercase tracking-wider text-neutral-800 block">
            Quick Presets ({presentCount} Present)
          </span>
          <CourtPresetList
            choices={choices}
            presentCount={presentCount}
            courtCount={courtCount}
            isChoiceCurrent={isChoiceCurrent}
            isChoiceDisabled={() => isPending || isCourtConfigPending}
            testIdPrefix="preset-choice"
            onApplyChoice={onApplyChoice}
          />
        </div>
      )}

      {/* Active Courts Counter */}
      <div className="flex items-center justify-between gap-3 pt-4 border-t border-divider">
        <div className="min-w-0">
          <span className="font-display text-base sm:text-lg font-black uppercase tracking-wider text-black block">
            Active Courts
          </span>
          <span className="text-xs font-semibold text-neutral-500 block">
            3p (2v1) &amp; 2p (1v1) are unrated
          </span>
        </div>
        <CourtCountStepper
          courts={courtCount}
          canDecrease={courtCount > 1 && !isPending}
          canIncrease={courtCount < maxCourtsFor(presentCount) && !isPending}
          onDecrease={onDecrease}
          onIncrease={onIncrease}
        />
      </div>

      {/* Individual Court Rows */}
      <CourtSizeRows
        courtPlayerCounts={courtPlayerCounts}
        courts={courtCount}
        disabled={isPending}
        onChange={(index, size) => onCourtSizeChange(index, size)}
      />
    </div>
  );
}
