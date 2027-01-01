"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { BottomSheet } from "@/components/ui/bottom-sheet";
import { Button } from "@/components/ui/button";
import { SegmentedTabs } from "@/components/ui/segmented-tabs";
import { InlineResultLogger, type RosterPlayerOption } from "@/components/training/inline-result-logger";
import { EditableAttemptRow } from "@/components/training/drill-history-client";
import { EditableTargetBenchmark } from "@/components/training/editable-target-benchmark";
import { PickleballMedal } from "@/components/training/pickleball-medal";
import { ChevronDownIcon, ChevronLeftIcon, ChevronRightIcon } from "@/components/ui/icons";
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
  /** List of drills in the plan so the user can swipe or step between them. */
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
  const carouselRef = useRef<HTMLDivElement | null>(null);
  const isProgrammaticScrollRef = useRef(false);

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
  const activeChallenge = normalizedDrills[safeIndex]?.challenge ?? null;
  const hasMultipleDrills = normalizedDrills.length > 1;

  const settleTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const getSlideLeft = (el: HTMLDivElement, idx: number): number => {
    const child = el.children[idx] as HTMLElement | undefined;
    return child ? child.offsetLeft : idx * el.clientWidth;
  };

  // Position the carousel at the clicked drill when the drawer opens.
  useEffect(() => {
    if (!isOpen || !hasMultipleDrills) return;
    const el = carouselRef.current;
    if (!el) return;
    if (el.clientWidth > 0) {
      isProgrammaticScrollRef.current = true;
      el.scrollTo({ left: getSlideLeft(el, safeIndex), behavior: "instant" });
      requestAnimationFrame(() => {
        isProgrammaticScrollRef.current = false;
      });
    }
    // Only snap immediately when opening the drawer; subsequent changes come from scroll or stepper clicks.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  useEffect(() => {
    return () => {
      if (settleTimerRef.current) clearTimeout(settleTimerRef.current);
    };
  }, []);

  const scrollToDrill = useCallback(
    (idx: number) => {
      if (settleTimerRef.current) clearTimeout(settleTimerRef.current);
      onSelectIndex?.(idx);
      const el = carouselRef.current;
      if (!el || el.clientWidth <= 0) return;
      isProgrammaticScrollRef.current = true;
      el.scrollTo({ left: getSlideLeft(el, idx), behavior: "smooth" });
      setTimeout(() => {
        isProgrammaticScrollRef.current = false;
      }, 350);
    },
    [onSelectIndex],
  );

  const handleCarouselScroll = () => {
    if (isProgrammaticScrollRef.current) return;
    const el = carouselRef.current;
    if (!el || el.clientWidth <= 0) return;

    let nearestIdx = safeIndex;
    let minDist = Infinity;
    for (let i = 0; i < normalizedDrills.length; i++) {
      const dist = Math.abs(el.scrollLeft - getSlideLeft(el, i));
      if (dist < minDist) {
        minDist = dist;
        nearestIdx = i;
      }
    }

    if (onSelectIndex && nearestIdx !== safeIndex) {
      onSelectIndex(nearestIdx);
    }

    if (settleTimerRef.current) clearTimeout(settleTimerRef.current);
    settleTimerRef.current = setTimeout(() => {
      if (isProgrammaticScrollRef.current) return;
      const targetLeft = getSlideLeft(el, nearestIdx);
      if (Math.abs(el.scrollLeft - targetLeft) > 2) {
        isProgrammaticScrollRef.current = true;
        el.scrollTo({ left: targetLeft, behavior: "smooth" });
        setTimeout(() => {
          isProgrammaticScrollRef.current = false;
        }, 250);
      }
    }, 110);
  };

  if (!activeChallenge) return null;

  return (
    <BottomSheet
      isOpen={isOpen}
      onClose={onClose}
      ariaLabel={`${activeChallenge.title} score entry and history`}
      dataTestId="drill-preview-drawer"
      closeButtonAriaLabel="Close drill drawer"
    >
      <div className="space-y-3">
        {/* Continuous horizontal scroll-snap carousel (works with trackpad, mouse, and touch) */}
        <div
          ref={carouselRef}
          onScroll={handleCarouselScroll}
          className={`flex w-full ${
            hasMultipleDrills
              ? "gap-4 overflow-x-auto snap-x snap-mandatory overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
              : "overflow-hidden"
          }`}
        >
          {normalizedDrills.map((entry) => {
            const challenge = entry.challenge;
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

            const effectiveTarget = entry.targetBenchmark ?? challenge.defaultTargetGoal ?? null;
            const targetText =
              entry.customGoalDescription ??
              (effectiveTarget != null
                ? `Target: ${formatTargetDisplay({
                    trackingFormat: challenge.trackingFormat,
                    target: effectiveTarget,
                    scoreUnit: challenge.scoreUnit,
                  })}`
                : null);

            const historyHref = `/training/drills/${challenge.id}${groupId ? `?group=${encodeURIComponent(groupId)}` : ""}`;
            const visibleResults = recentResults.slice(0, 5);

            return (
              <div
                key={challenge.id}
                className="w-full shrink-0 snap-start snap-always space-y-4"
              >
                {/* Header */}
                <div className="space-y-1.5 pr-14">
                  <h2 className="font-display text-xl sm:text-2xl font-black uppercase tracking-tight text-black leading-tight">
                    {challenge.title}
                  </h2>
                  {entry.customGoalDescription ? (
                    <p className="text-xs font-bold text-neutral-600">{entry.customGoalDescription}</p>
                  ) : !groupId && challenge.participantFormat !== "group" && currentUserId ? (
                    <EditableTargetBenchmark
                      challengeId={challenge.id}
                      challengeTitle={challenge.title}
                      trackingFormat={challenge.trackingFormat}
                      scoreUnit={challenge.scoreUnit}
                      targetBenchmark={entry.targetBenchmark}
                      defaultTargetGoal={challenge.defaultTargetGoal}
                      canEdit={true}
                    />
                  ) : targetText ? (
                    <p className="text-xs font-bold text-neutral-600">{targetText}</p>
                  ) : null}
                </div>

                {/* Collapsible How to Practice */}
                {challenge.instructions && (
                  <details
                    data-testid={`drawer-instructions-${challenge.id}`}
                    className="group/inst rounded-xl border-2 border-black/15 bg-white"
                  >
                    <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-3 py-2 text-xs font-bold text-black select-none [&::-webkit-details-marker]:hidden">
                      <span>
                        How to practice
                        {challenge.recommendedDurationMinutes ? (
                          <span className="font-semibold text-neutral-600">
                            {" "}· {challenge.recommendedDurationMinutes} min
                          </span>
                        ) : null}
                      </span>
                      <ChevronDownIcon className="h-3.5 w-3.5 text-neutral-600 transition-transform group-open/inst:rotate-180 shrink-0" />
                    </summary>
                    <p className="px-3 pb-2.5 text-xs leading-relaxed text-neutral-700">
                      {challenge.instructions}
                    </p>
                  </details>
                )}

                {/* Tabs: Score Entry (default) | History */}
                <SegmentedTabs
                  ariaLabel="Drill drawer sections"
                  value={activeTab}
                  onChange={setActiveTab}
                  items={[
                    { value: "log", label: "Log Attempt" },
                    { value: "history", label: "History" },
                  ]}
                />

                {/* Tab Panel: Score Entry */}
                {activeTab === "log" && (
                  <div role="tabpanel" aria-label="Log Attempt">
                    <InlineResultLogger
                      challenge={challenge}
                      groupId={groupId}
                      planItemId={entry.planItemId ?? null}
                      rosterPlayers={rosterPlayers}
                      currentUserId={currentUserId}
                      lastResult={lastResults[challenge.id] ?? null}
                      personalBest={personalBest}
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
                            const isPartnerAttempt = Boolean(
                              currentUserId &&
                                currentUserId !== "signed-in" &&
                                r.accountId !== currentUserId &&
                                r.loggedByPlayerId !== currentUserId &&
                                (r.participants ?? []).some(
                                  (p) =>
                                    (p.accountId === currentUserId || p.playerId === currentUserId) &&
                                    p.status === "accepted",
                                ),
                            );

                            return (
                              <li key={r.id} className="px-3.5 py-2.5">
                                <EditableAttemptRow
                                  resultId={r.id}
                                  challenge={challenge}
                                  groupId={groupId ?? null}
                                  initialScorePrimary={r.scorePrimary}
                                  initialScoreSecondary={r.scoreSecondary}
                                  initialNotes={r.notes}
                                  initialRecordedAt={dateObj}
                                  attemptLabel={`${formatted} on ${dateLabel}`}
                                  canEdit={true}
                                  canDelete={true}
                                  deleteInsideEdit={true}
                                  isPartnerAttempt={isPartnerAttempt}
                                >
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
                                </EditableAttemptRow>
                              </li>
                            );
                          })}
                        </ul>
                      ) : (
                        <div className="p-4 rounded-2xl border-2 border-dashed border-black/20 bg-white text-center">
                          <p className="text-xs font-medium text-neutral-600">
                            No attempts yet. Log your first score.
                          </p>
                        </div>
                      )}
                    </div>

                    {/* Full History Link */}
                    <Link
                      href={historyHref}
                      onClick={onClose}
                      className="inline-flex items-center justify-center w-full min-h-[44px] py-2.5 px-4 rounded-xl bg-accent hover:bg-accent-hover text-black border-2 border-black text-sm font-bold shadow-[2px_2px_0px_0px_#000] active:translate-x-[1px] active:translate-y-[1px] transition-colors touch-manipulation select-none"
                    >
                      View Full History →
                    </Link>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Bottom Drill Counter & Stepper (stationary) */}
        {hasMultipleDrills && (
          <div
            className="flex items-center justify-center gap-3 pt-1"
            role="group"
            aria-label="Switch drill"
          >
            <Button
              type="button"
              variant="icon"
              size="sm"
              onClick={() => scrollToDrill(safeIndex - 1)}
              disabled={safeIndex <= 0}
              aria-label="Previous drill"
              className="min-w-[36px] px-2 touch-manipulation"
            >
              <ChevronLeftIcon className="h-4 w-4" />
            </Button>
            <span
              data-testid="drill-carousel-counter"
              aria-live="polite"
              className="min-w-[4.5rem] text-center font-mono text-xs font-bold tabular-nums text-neutral-600"
            >
              {safeIndex + 1} of {normalizedDrills.length}
            </span>
            <Button
              type="button"
              variant="icon"
              size="sm"
              onClick={() => scrollToDrill(safeIndex + 1)}
              disabled={safeIndex >= normalizedDrills.length - 1}
              aria-label="Next drill"
              className="min-w-[36px] px-2 touch-manipulation"
            >
              <ChevronRightIcon className="h-4 w-4" />
            </Button>
          </div>
        )}
      </div>
    </BottomSheet>
  );
}
