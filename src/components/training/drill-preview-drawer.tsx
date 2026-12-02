"use client";

import React, { useRef, useState } from "react";
import Link from "next/link";
import { BottomSheet } from "@/components/ui/bottom-sheet";
import { InlineResultLogger, type RosterPlayerOption } from "@/components/training/inline-result-logger";
import { PickleballMedal } from "@/components/training/pickleball-medal";
import { formatMetricDisplay, formatTargetDisplay } from "@/lib/domain/training-calculator";
import { formatLastResultValue, formatShortDate, type LastResultSummary } from "@/lib/domain/training-history";
import type { ChallengeTemplateRecord, TrainingResultRecord } from "@/lib/domain/types";

export interface DrawerDrillEntry {
  readonly challenge: ChallengeTemplateRecord;
  readonly planItemId?: string | null;
  readonly targetBenchmark?: number | null;
  readonly customGoalDescription?: string | null;
}

export interface DrillPreviewDrawerProps {
  readonly isOpen: boolean;
  readonly onClose: () => void;
  /** List of drills in the plan so the user can swipe or tap dots to switch between them. */
  readonly drills?: readonly DrawerDrillEntry[];
  readonly activeIndex?: number;
  readonly onSelectIndex?: (index: number) => void;
  /** Single-drill fallback when `drills` is not provided. */
  readonly challenge?: ChallengeTemplateRecord | null;
  readonly personalBest?: number | null;
  readonly personalBests?: Readonly<Record<string, number>>;
  readonly recentResults?: readonly TrainingResultRecord[];
  readonly recentResultsByChallenge?: Readonly<Record<string, readonly TrainingResultRecord[]>>;
  readonly lastResults?: Readonly<Record<string, LastResultSummary>>;
  readonly rosterPlayers?: readonly RosterPlayerOption[];
  readonly currentUserId?: string | null;
  readonly targetBenchmark?: number | null;
  readonly customGoalDescription?: string | null;
  readonly groupId?: string | null;
  readonly initialTab?: "log" | "history";
  readonly onResultSaved?: (challengeId: string, metricValue: number, isPersonalBest: boolean) => void;
  readonly onResultUndone?: (challengeId: string, personalBest: number | null) => void;
}

const SWIPE_THRESHOLD_PX = 56;

export function DrillPreviewDrawer({
  isOpen,
  onClose,
  drills,
  activeIndex = 0,
  onSelectIndex,
  challenge: singleChallenge = null,
  personalBest: singlePersonalBest = null,
  personalBests = {},
  recentResults: singleRecentResults = [],
  recentResultsByChallenge = {},
  lastResults = {},
  rosterPlayers = [],
  currentUserId,
  targetBenchmark: singleTargetBenchmark = null,
  customGoalDescription: singleCustomGoalDescription = null,
  groupId = null,
  initialTab = "log",
  onResultSaved,
  onResultUndone,
}: DrillPreviewDrawerProps) {
  const [activeTab, setActiveTab] = useState<"log" | "history">(initialTab);
  const [prevIsOpen, setPrevIsOpen] = useState(isOpen);
  const swipeStartRef = useRef<{ x: number; y: number } | null>(null);

  if (isOpen !== prevIsOpen) {
    setPrevIsOpen(isOpen);
    if (isOpen) {
      setActiveTab(initialTab);
    }
  }

  const normalizedDrills: readonly DrawerDrillEntry[] =
    drills && drills.length > 0
      ? drills
      : singleChallenge
      ? [
          {
            challenge: singleChallenge,
            targetBenchmark: singleTargetBenchmark,
            customGoalDescription: singleCustomGoalDescription,
          },
        ]
      : [];

  const safeIndex = Math.max(0, Math.min(activeIndex, normalizedDrills.length - 1));
  const activeEntry = normalizedDrills[safeIndex];
  const challenge = activeEntry?.challenge ?? null;

  if (!challenge) return null;

  const personalBest =
    drills && drills.length > 0
      ? (personalBests[challenge.id] ?? null)
      : (singlePersonalBest ?? personalBests[challenge.id] ?? null);
  const recentResults =
    drills && drills.length > 0
      ? (recentResultsByChallenge[challenge.id] ?? [])
      : singleRecentResults.length > 0
      ? singleRecentResults
      : (recentResultsByChallenge[challenge.id] ?? []);

  const effectiveTarget = activeEntry.targetBenchmark ?? challenge.defaultTargetGoal ?? null;
  const targetText =
    activeEntry.customGoalDescription ??
    (effectiveTarget != null
      ? `Target: ${formatTargetDisplay({
          trackingFormat: challenge.trackingFormat,
          target: effectiveTarget,
          scoreUnit: challenge.scoreUnit,
        })}`
      : null);

  const historyHref = `/training/drills/${challenge.id}${groupId ? `?group=${encodeURIComponent(groupId)}` : ""}`;
  const visibleResults = recentResults.slice(0, 5);
  const hasMultipleDrills = normalizedDrills.length > 1;

  const handleTouchStart = (e: React.TouchEvent) => {
    if (!hasMultipleDrills || !onSelectIndex || e.touches.length !== 1) return;
    swipeStartRef.current = {
      x: e.touches[0].clientX,
      y: e.touches[0].clientY,
    };
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (!swipeStartRef.current || !hasMultipleDrills || !onSelectIndex || e.changedTouches.length !== 1) {
      swipeStartRef.current = null;
      return;
    }
    const dx = e.changedTouches[0].clientX - swipeStartRef.current.x;
    const dy = e.changedTouches[0].clientY - swipeStartRef.current.y;
    swipeStartRef.current = null;

    if (Math.abs(dx) >= SWIPE_THRESHOLD_PX && Math.abs(dx) > Math.abs(dy) * 1.5) {
      if (dx < 0) {
        onSelectIndex((safeIndex + 1) % normalizedDrills.length);
      } else {
        onSelectIndex((safeIndex - 1 + normalizedDrills.length) % normalizedDrills.length);
      }
    }
  };

  return (
    <BottomSheet
      isOpen={isOpen}
      onClose={onClose}
      ariaLabel={`${challenge.title} score entry and history`}
      dataTestId="drill-preview-drawer"
      closeButtonAriaLabel="Close drill drawer"
    >
      <div
        className="space-y-4"
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
      >
        {/* Header */}
        <div className="pr-8">
          <h2 className="font-display text-xl sm:text-2xl font-black uppercase tracking-tight text-black leading-tight">
            {challenge.title}
          </h2>
          {targetText && (
            <p className="text-xs font-bold text-neutral-600 mt-1">{targetText}</p>
          )}
        </div>

        {/* Tabs: Score Entry (default) | History */}
        <div
          role="tablist"
          aria-label="Drill drawer sections"
          className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-neutral-100 border-2 border-black"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "log"}
            onClick={() => setActiveTab("log")}
            className={`min-h-[38px] rounded-lg text-xs sm:text-sm font-bold transition-colors cursor-pointer touch-manipulation select-none ${
              activeTab === "log"
                ? "bg-[#ccff00] text-black border border-black"
                : "text-neutral-700 hover:text-black border border-transparent"
            }`}
          >
            Log Attempt
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "history"}
            onClick={() => setActiveTab("history")}
            className={`min-h-[38px] rounded-lg text-xs sm:text-sm font-bold transition-colors cursor-pointer touch-manipulation select-none ${
              activeTab === "history"
                ? "bg-[#ccff00] text-black border border-black"
                : "text-neutral-700 hover:text-black border border-transparent"
            }`}
          >
            History
          </button>
        </div>

        {/* Tab Panel: Score Entry */}
        {activeTab === "log" && (
          <div role="tabpanel" aria-label="Log Attempt">
            <InlineResultLogger
              key={challenge.id}
              challenge={challenge}
              groupId={groupId}
              planItemId={activeEntry.planItemId ?? null}
              rosterPlayers={rosterPlayers}
              currentUserId={currentUserId}
              lastResult={lastResults[challenge.id] ?? null}
              initialOpen={true}
              hideToggleButton={true}
              hideCloseButton={true}
              onResultSaved={(metricValue, isPB) => {
                if (onResultSaved) onResultSaved(challenge.id, metricValue, isPB);
              }}
              onResultUndone={(pb) => {
                if (onResultUndone) onResultUndone(challenge.id, pb);
              }}
            />
          </div>
        )}

        {/* Tab Panel: History */}
        {activeTab === "history" && (
          <div role="tabpanel" aria-label="History" className="space-y-4">
            {/* Personal Best */}
            <div
              data-testid="drawer-personal-best"
              className="flex items-center gap-3 p-3.5 rounded-2xl bg-white border-2 border-black"
            >
              <PickleballMedal
                rank={1}
                size={32}
                decorative
                className={`shrink-0 ${personalBest != null ? "" : "grayscale opacity-40"}`}
              />
              <div className="min-w-0 flex-1">
                <span className="text-xs font-bold text-neutral-600 block">Personal Best</span>
                <span className="font-display text-xl font-black text-black leading-tight block">
                  {personalBest != null
                    ? formatMetricDisplay({
                        trackingFormat: challenge.trackingFormat,
                        metricValue: personalBest,
                        scoreUnit: challenge.scoreUnit,
                      })
                    : "No attempts yet"}
                </span>
              </div>
            </div>

            {/* Recent Results */}
            <div className="space-y-2">
              <h3 className="text-xs font-bold uppercase tracking-wide text-neutral-600">
                Recent Results
              </h3>
              {visibleResults.length > 0 ? (
                <ul className="rounded-2xl border-2 border-black bg-white divide-y divide-black/10 overflow-hidden">
                  {visibleResults.map((r) => {
                    const formatted = formatLastResultValue(challenge, {
                      scorePrimary: r.scorePrimary,
                      scoreSecondary: r.scoreSecondary ?? null,
                      metricValue: r.metricValue,
                    });
                    const dateObj = r.recordedAt instanceof Date ? r.recordedAt : new Date(r.recordedAt);
                    const dateLabel = formatShortDate(dateObj);
                    const partners = (r.participants ?? [])
                      .filter((p) => p.role === "partner" && p.playerName)
                      .map((p) => p.playerName!);

                    return (
                      <li key={r.id} className="px-3.5 py-2.5 flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <span className="font-display text-sm font-black text-black block">
                            {formatted}
                          </span>
                          <span className="text-xs font-medium text-neutral-600 block">
                            {dateObj.toLocaleDateString("en-US", { weekday: "short" })}, {dateLabel}
                            {partners.length > 0 ? ` · with ${partners.join(", ")}` : ""}
                          </span>
                          {r.notes && (
                            <span className="text-xs text-neutral-500 italic block mt-0.5">
                              &ldquo;{r.notes}&rdquo;
                            </span>
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <div className="p-4 rounded-2xl border-2 border-dashed border-black/20 bg-white text-center">
                  <p className="text-xs font-medium text-neutral-600">
                    No attempts recorded yet. Switch to Log Attempt to record your first score.
                  </p>
                </div>
              )}
            </div>

            {/* Full History Link */}
            <Link
              href={historyHref}
              onClick={onClose}
              className="inline-flex items-center justify-center w-full min-h-[44px] py-2.5 px-4 rounded-xl bg-[#ccff00] hover:bg-[#b8e600] text-black border-2 border-black text-sm font-bold shadow-[2px_2px_0px_0px_#000] active:translate-x-[1px] active:translate-y-[1px] transition-colors touch-manipulation select-none"
            >
              View Full History →
            </Link>
          </div>
        )}

        {/* Bottom Drill Indicator Dots */}
        {hasMultipleDrills && (
          <div
            className="flex items-center justify-center gap-2 pt-1"
            role="group"
            aria-label="Switch drill"
          >
            {normalizedDrills.map((entry, idx) => {
              const isActive = idx === safeIndex;
              return (
                <button
                  key={entry.challenge.id}
                  type="button"
                  onClick={() => onSelectIndex?.(idx)}
                  aria-label={`Go to ${entry.challenge.title}`}
                  aria-current={isActive ? "true" : undefined}
                  className={`h-2.5 rounded-full border border-black transition-all cursor-pointer touch-manipulation ${
                    isActive
                      ? "w-6 bg-[#ccff00]"
                      : "w-2.5 bg-neutral-200 hover:bg-neutral-300"
                  }`}
                />
              );
            })}
          </div>
        )}
      </div>
    </BottomSheet>
  );
}
