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
import { RellyMascot } from "@/components/ui/relly-mascot";
import { ChevronLeftIcon, ChevronRightIcon, PlayIcon, ZapIcon } from "@/components/ui/icons";
import {
  formatTargetDisplay,
  getSafeYouTubeUrl,
  splitMetricParts,
} from "@/lib/domain/training-calculator";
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

function splitInstructionBullets(instructions: string): readonly string[] {
  const lines = instructions
    .split(/\r?\n/)
    .map((line) => line.replace(/^[-•*\d.)\s]+/, "").trim())
    .filter(Boolean);
  if (lines.length > 1) return lines;
  const sentences = instructions
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);
  return sentences.length > 1 ? sentences : [instructions.trim()];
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
  const [showInstructions, setShowInstructions] = useState(false);
  const [celebratingSave, setCelebratingSave] = useState<{
    readonly challengeId: string;
    readonly pointsEarned: number;
    readonly isPersonalBest: boolean;
  } | null>(null);
  const [prevIsOpen, setPrevIsOpen] = useState(isOpen);
  const carouselRef = useRef<HTMLDivElement | null>(null);
  const isProgrammaticScrollRef = useRef(false);

  if (isOpen !== prevIsOpen) {
    setPrevIsOpen(isOpen);
    if (isOpen) {
      setActiveTab(initialTab);
      setShowInstructions(false);
      setCelebratingSave(null);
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

  const activeHasHelp = Boolean(
    activeChallenge.instructions || getSafeYouTubeUrl(activeChallenge.videoUrl),
  );
  const isActiveCelebrating = celebratingSave?.challengeId === activeChallenge.id;

  return (
    <BottomSheet
      isOpen={isOpen}
      onClose={onClose}
      ariaLabel={`${activeChallenge.title} score entry and history`}
      dataTestId="drill-preview-drawer"
      closeButtonAriaLabel="Close drill drawer"
      headerActions={
        activeHasHelp && !isActiveCelebrating ? (
          <button
            type="button"
            data-testid="drawer-help-toggle"
            aria-label="How to practice"
            aria-expanded={showInstructions}
            onClick={() => setShowInstructions((prev) => !prev)}
            className={`relative flex h-9 w-9 shrink-0 items-center justify-center rounded-full border-2 border-black text-sm font-black text-black shadow-[2px_2px_0px_0px_#000] active:translate-x-0.5 active:translate-y-0.5 active:shadow-[1px_1px_0px_0px_#000] transition-[transform,background-color,box-shadow] cursor-pointer touch-manipulation select-none before:content-[''] before:absolute before:-inset-1 ${
              showInstructions
                ? "bg-accent hover:bg-accent-hover"
                : "bg-white hover:bg-neutral-100"
            }`}
          >
            ?
          </button>
        ) : undefined
      }
      footer={
        hasMultipleDrills ? (
          <div
            className="flex items-center justify-center gap-3"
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
        ) : undefined
      }
    >
      <div>
        {/* Continuous horizontal scroll-snap carousel (works with trackpad, mouse, and touch) */}
        <div
          ref={carouselRef}
          onScroll={handleCarouselScroll}
          className={`flex w-full ${
            hasMultipleDrills
              ? "gap-4 overflow-x-auto snap-x snap-mandatory overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
              : ""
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

            const demoUrl = getSafeYouTubeUrl(challenge.videoUrl);
            const hasHelp = Boolean(challenge.instructions || demoUrl);
            const instructionBullets = challenge.instructions
              ? splitInstructionBullets(challenge.instructions)
              : [];

            const historyHref = `/training/drills/${challenge.id}${groupId ? `?group=${encodeURIComponent(groupId)}` : ""}`;
            const visibleResults = recentResults.slice(0, 5);
            const pbParts =
              personalBest != null
                ? splitMetricParts({
                    trackingFormat: challenge.trackingFormat,
                    metricValue: personalBest,
                    scoreUnit: challenge.scoreUnit,
                  })
                : null;

            const isCelebrating = celebratingSave?.challengeId === challenge.id;

            return (
              <div
                key={challenge.id}
                className="w-full shrink-0 snap-start snap-always space-y-4 pb-1 pr-1"
              >
                {/* Header */}
                <div className={`space-y-1 ${hasHelp && !isCelebrating ? "pr-24" : "pr-12"}`}>
                  <h2 className="font-display text-2xl sm:text-[28px] font-black uppercase tracking-tight text-black leading-[1.05]">
                    {challenge.title}
                  </h2>
                  {!isCelebrating &&
                    (entry.customGoalDescription ? (
                      <p className="text-xs sm:text-sm font-bold text-neutral-600">
                        {entry.customGoalDescription}
                      </p>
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
                      <p className="text-xs sm:text-sm font-bold text-neutral-600">{targetText}</p>
                    ) : null)}
                </div>

                {isCelebrating ? (
                  <div
                    data-testid="drawer-save-celebration"
                    className="py-4 text-center space-y-4"
                  >
                    <RellyMascot pose="celebrate" size="lg" className="mx-auto" />
                    <div className="space-y-1">
                      <p className="font-display text-2xl font-black uppercase text-black leading-none">
                        {celebratingSave.isPersonalBest ? "New Personal Best!" : "Attempt Logged!"}
                      </p>
                      <p className="inline-flex items-center justify-center gap-1 font-display text-lg font-black uppercase text-black tabular-nums">
                        <ZapIcon className="h-4 w-4 fill-accent text-black shrink-0" />
                        <span>{`+${celebratingSave.pointsEarned} XP`}</span>
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setCelebratingSave(null)}
                      className="inline-flex items-center justify-center w-full min-h-[52px] py-3 px-4 rounded-2xl bg-accent hover:bg-accent-hover text-black border-2 border-black text-base font-black shadow-[3px_3px_0px_0px_#000] active:translate-x-0.5 active:translate-y-0.5 active:shadow-[1px_1px_0px_0px_#000] transition-[transform,background-color,box-shadow] cursor-pointer touch-manipulation select-none"
                    >
                      Record Another Attempt
                    </button>
                  </div>
                ) : (
                  <>
                    {/* Toggleable How to Practice Card (revealed via ? button) */}
                    {showInstructions && hasHelp && (
                      <div
                        data-testid={`drawer-instructions-${challenge.id}`}
                        className="rounded-2xl border-2 border-black bg-white p-4 space-y-2.5"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-sm font-black text-black">
                            How to practice
                            {challenge.recommendedDurationMinutes ? (
                              <span className="font-bold text-neutral-700">
                                {" "}· {challenge.recommendedDurationMinutes} min
                              </span>
                            ) : null}
                          </span>

                          {demoUrl && (
                            <a
                              href={demoUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1.5 rounded-full border-2 border-black bg-accent hover:bg-accent-hover px-3 py-1 text-xs font-black text-black shadow-[2px_2px_0px_0px_#000] active:translate-x-0.5 active:translate-y-0.5 active:shadow-none transition-[transform,background-color,box-shadow]"
                            >
                              <PlayIcon className="h-3 w-3 fill-current" />
                              <span>Watch Demo</span>
                            </a>
                          )}
                        </div>

                        {instructionBullets.length > 0 && (
                          <ul className="list-disc pl-4 space-y-1.5 text-xs sm:text-sm font-medium leading-relaxed text-neutral-700">
                            {instructionBullets.map((step, i) => (
                              <li key={i}>{step}</li>
                            ))}
                          </ul>
                        )}
                      </div>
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
                          drawerMode={true}
                          onResultSaved={(metricValue, isPB, details) => {
                            setShowInstructions(false);
                            setCelebratingSave({
                              challengeId: challenge.id,
                              pointsEarned: details?.pointsEarned ?? 10,
                              isPersonalBest: isPB,
                            });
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
                    {visibleResults.length === 0 ? (
                      <div
                        data-testid="drawer-history-empty"
                        className="py-5 text-center space-y-3"
                      >
                        <PickleballMedal
                          rank={1}
                          size={48}
                          decorative
                          className="mx-auto grayscale opacity-45"
                        />
                        <div className="space-y-1">
                          <p className="text-base font-extrabold text-black">
                            No attempts logged yet.
                          </p>
                          <p className="text-sm font-medium text-neutral-600">
                            Your first score sets your starting point.
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => setActiveTab("log")}
                          className="inline-flex items-center justify-center w-full min-h-[50px] py-3 px-4 rounded-2xl bg-accent hover:bg-accent-hover text-black border-2 border-black text-sm sm:text-base font-black shadow-[3px_3px_0px_0px_#000] active:translate-x-0.5 active:translate-y-0.5 active:shadow-[1px_1px_0px_0px_#000] transition-[transform,background-color,box-shadow] cursor-pointer touch-manipulation select-none"
                        >
                          Log First Attempt
                        </button>
                      </div>
                    ) : (
                      <>
                        {/* Personal Best Header */}
                        {pbParts && (
                          <div
                            data-testid="drawer-personal-best"
                            className="flex items-center gap-3 pt-1"
                          >
                            <PickleballMedal rank={1} size={40} decorative className="shrink-0" />
                            <div className="min-w-0">
                              <span className="text-xs font-extrabold uppercase tracking-wider text-neutral-600 block">
                                Personal Best
                              </span>
                              <div className="flex items-baseline gap-1.5 leading-none mt-0.5">
                                <span className="font-display text-3xl font-black text-black tabular-nums">
                                  {pbParts.value}
                                </span>
                                {pbParts.unit && (
                                  <span className="text-sm sm:text-base font-extrabold text-black">
                                    {pbParts.unit}
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>
                        )}

                        {/* Hairline-divided Recent Results */}
                        <ul className="border-t-2 border-black/10 divide-y divide-black/10">
                          {visibleResults.map((r) => {
                            const formatted = formatLastResultValue(challenge, {
                              scorePrimary: r.scorePrimary,
                              scoreSecondary: r.scoreSecondary ?? null,
                              metricValue: r.metricValue,
                            });
                            const parts = splitMetricParts({
                              trackingFormat: challenge.trackingFormat,
                              metricValue: r.metricValue,
                              scoreUnit: challenge.scoreUnit,
                              scorePrimary: r.scorePrimary,
                            });
                            const isPbRow =
                              personalBest != null &&
                              Math.abs(r.metricValue - personalBest) < 0.001;
                            const dateObj =
                              r.recordedAt instanceof Date ? r.recordedAt : new Date(r.recordedAt);
                            const dateLabel = formatShortDate(dateObj);
                            const fullDateLabel = dateObj.toLocaleDateString("en-US", {
                              month: "short",
                              day: "numeric",
                              year: "numeric",
                            });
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
                              <li key={r.id} className="py-3">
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
                                  deleteInsideEdit={false}
                                  isPartnerAttempt={isPartnerAttempt}
                                >
                                  <div className="flex items-center gap-1.5 flex-wrap">
                                    <span className="font-display text-2xl font-black text-black leading-none tabular-nums">
                                      {parts.value}
                                    </span>
                                    {parts.unit && (
                                      <span className="text-sm font-extrabold text-black">
                                        {parts.unit}
                                      </span>
                                    )}
                                    {isPbRow && (
                                      <span className="px-1.5 py-0.5 rounded-md border-[1.5px] border-black bg-accent text-[10px] font-black uppercase leading-none text-black">
                                        PB
                                      </span>
                                    )}
                                  </div>
                                  <span className="text-xs font-semibold text-neutral-600 block mt-0.5">
                                    {fullDateLabel}
                                    {partners.length > 0 ? ` · with ${partners.join(", ")}` : ""}
                                  </span>
                                  {r.notes && (
                                    <span className="text-xs font-medium text-black block mt-1">
                                      &ldquo;{r.notes}&rdquo;
                                    </span>
                                  )}
                                </EditableAttemptRow>
                              </li>
                            );
                          })}
                        </ul>

                        {/* Full History Link */}
                        <Link
                          href={historyHref}
                          onClick={onClose}
                          className="inline-flex items-center justify-center w-full min-h-[50px] py-3 px-4 rounded-2xl bg-accent hover:bg-accent-hover text-black border-2 border-black text-sm sm:text-base font-black shadow-[3px_3px_0px_0px_#000] active:translate-x-0.5 active:translate-y-0.5 active:shadow-[1px_1px_0px_0px_#000] transition-[transform,background-color,box-shadow] touch-manipulation select-none"
                        >
                          View Full History →
                        </Link>
                      </>
                    )}
                  </div>
                )}
                  </>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </BottomSheet>
  );
}
