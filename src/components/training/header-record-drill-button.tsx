"use client";

import React, { useState } from "react";
import { PlusIcon } from "@/components/ui/icons";
import { MOBILE_SCROLL_ACCENT_ICON_BUTTON_CLASS } from "@/components/ui/mobile-scroll-header";
import { BottomSheet } from "@/components/ui/bottom-sheet";
import {
  DrillPreviewDrawer,
  type DrawerDrillEntry,
} from "@/components/training/drill-preview-drawer";
import {
  InlineResultLogger,
  type RosterPlayerOption,
} from "@/components/training/inline-result-logger";
import type { LastResultSummary } from "@/lib/domain/training-history";
import type { ChallengeTemplateRecord, TrainingResultRecord } from "@/lib/domain/types";

export interface HeaderRecordDrillButtonProps {
  /** Drills from the active weekly plan (opens DrillPreviewDrawer directly when non-empty). */
  readonly planDrills: readonly DrawerDrillEntry[];
  /** Fallback library drills when the user has no drills in the active plan yet. */
  readonly fallbackChallenges: readonly ChallengeTemplateRecord[];
  /** Initial index into `planDrills` (e.g., first uncompleted drill). */
  readonly initialDrillIndex?: number;
  readonly personalBests?: Readonly<Record<string, number>>;
  readonly recentResultsByChallenge?: Readonly<Record<string, readonly TrainingResultRecord[]>>;
  readonly lastResults?: Readonly<Record<string, LastResultSummary>>;
  readonly rosterPlayers?: readonly RosterPlayerOption[];
  readonly currentUserId?: string | null;
  readonly groupId?: string | null;
}

export function HeaderRecordDrillButton({
  planDrills,
  fallbackChallenges,
  initialDrillIndex = 0,
  personalBests = {},
  recentResultsByChallenge = {},
  lastResults = {},
  rosterPlayers = [],
  currentUserId = null,
  groupId = null,
}: HeaderRecordDrillButtonProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(initialDrillIndex);
  const [selectedFallbackId, setSelectedFallbackId] = useState<string>(
    () => fallbackChallenges[0]?.id ?? "",
  );

  const hasPlanDrills = planDrills.length > 0;
  const hasAnyDrills = hasPlanDrills || fallbackChallenges.length > 0;

  if (!hasAnyDrills) return null;

  const handleOpen = () => {
    setActiveIndex(initialDrillIndex);
    if (!selectedFallbackId && fallbackChallenges[0]) {
      setSelectedFallbackId(fallbackChallenges[0].id);
    }
    setIsOpen(true);
  };

  const selectedFallbackChallenge =
    fallbackChallenges.find((c) => c.id === selectedFallbackId) ?? fallbackChallenges[0] ?? null;

  return (
    <>
      <button
        type="button"
        onClick={handleOpen}
        aria-label="Log drill attempt"
        title="Log drill attempt"
        data-testid="header-record-drill-button"
        className={MOBILE_SCROLL_ACCENT_ICON_BUTTON_CLASS}
      >
        <PlusIcon className="h-4 w-4 stroke-[2.75]" />
      </button>

      {hasPlanDrills ? (
        <DrillPreviewDrawer
          isOpen={isOpen}
          onClose={() => setIsOpen(false)}
          drills={planDrills}
          activeIndex={activeIndex}
          onSelectIndex={setActiveIndex}
          personalBests={personalBests}
          recentResultsByChallenge={recentResultsByChallenge}
          lastResults={lastResults}
          rosterPlayers={rosterPlayers}
          currentUserId={currentUserId}
          groupId={groupId}
        />
      ) : (
        selectedFallbackChallenge && (
          <BottomSheet
            isOpen={isOpen}
            onClose={() => setIsOpen(false)}
            ariaLabel="Log drill attempt"
            dataTestId="header-record-drill-sheet"
            closeButtonAriaLabel="Close drill logger"
          >
            <div className="space-y-4">
              <div className="pr-12">
                <h2 className="font-display text-2xl font-black uppercase tracking-tight text-black leading-none">
                  Log Drill
                </h2>
              </div>

              <div>
                <label
                  htmlFor="header-log-drill-select"
                  className="block text-xs font-bold text-neutral-600 mb-1"
                >
                  Select Drill
                </label>
                <select
                  id="header-log-drill-select"
                  value={selectedFallbackChallenge.id}
                  onChange={(e) => setSelectedFallbackId(e.target.value)}
                  className="w-full min-h-11 px-3 text-base font-bold rounded-xl border-2 border-black bg-white text-black focus:outline-none focus:ring-2 focus:ring-inset focus:ring-black/20"
                >
                  {fallbackChallenges.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.title}
                    </option>
                  ))}
                </select>
              </div>

              <InlineResultLogger
                key={selectedFallbackChallenge.id}
                challenge={selectedFallbackChallenge}
                groupId={groupId}
                rosterPlayers={rosterPlayers}
                currentUserId={currentUserId}
                lastResult={lastResults[selectedFallbackChallenge.id] ?? null}
                personalBest={personalBests[selectedFallbackChallenge.id] ?? null}
                initialOpen={true}
                hideToggleButton={true}
                hideCloseButton={true}
                drawerMode={true}
                onResultSaved={() => setIsOpen(false)}
              />
            </div>
          </BottomSheet>
        )
      )}
    </>
  );
}
