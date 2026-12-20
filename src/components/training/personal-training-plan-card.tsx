"use client";

import React, { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  addDrillToPersonalPlanAction,
  removeDrillFromPersonalPlanAction,
} from "@/app/actions/training";
import type {
  PersonalTrainingPlanRecord,
  PersonalTrainingPlanItemRecord,
  ChallengeTemplateRecord,
  TrainingResultRecord,
} from "@/lib/domain/types";
import {
  formatTargetDisplay,
  formatWeekOf,
  getWeekNumberFromDate,
  getSundayFromYearWeek,
} from "@/lib/domain/training-calculator";
import { drillSkillLevelSearchText } from "@/lib/domain/drill-skill-levels";
import {
  TargetIcon,
  CheckIcon,
  ZapIcon,
  SearchIcon,
  XIcon,
  PlusIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
} from "@/components/ui/icons";
import { BottomSheet } from "@/components/ui/bottom-sheet";
import { type RosterPlayerOption } from "@/components/training/inline-result-logger";
import { DrillPreviewDrawer } from "@/components/training/drill-preview-drawer";
import { isGeneratedPlanTitle } from "@/components/training/plan-progress";
import { type PastPlanSummary } from "@/components/training/past-plans-modal";
import type { LastResultSummary } from "@/lib/domain/training-history";

export interface PersonalTrainingPlanCardProps {
  readonly currentPlan: {
    readonly plan: PersonalTrainingPlanRecord;
    readonly items: readonly PersonalTrainingPlanItemRecord[];
  } | null;
  readonly completedChallengeIds?: readonly string[];
  readonly weeklyAttemptCounts?: Readonly<Record<string, number>>;
  readonly isSignedIn: boolean;
  readonly currentAccountId?: string | null;
  readonly availableChallenges?: readonly ChallengeTemplateRecord[];
  readonly rosterPlayers?: readonly RosterPlayerOption[];
  readonly currentYear?: number;
  readonly currentWeekNumber?: number;
  /** Most recent result per drill id, shown as "Last time" in the logger. */
  readonly lastResults?: Readonly<Record<string, LastResultSummary>>;
  /** Personal best metric per drill id, shown in the drill preview drawer. */
  readonly personalBests?: Readonly<Record<string, number>>;
  /** Recent results per drill id, shown in the drill preview drawer. */
  readonly recentResultsByChallenge?: Readonly<Record<string, readonly TrainingResultRecord[]>>;
  /** All personal plans for this account. */
  readonly pastPlans?: readonly PastPlanSummary[];
  /** Whether the card is currently displaying a past plan (not current week). */
  readonly isViewingPastPlan?: boolean;
}

const categoryLabels: Record<string, string> = {
  dinking: "Dinking",
  third_shot: "Third Shot",
  kitchen_defense: "Defense",
  resets: "Resets",
  serves_returns: "Serves",
  speedups_firefights: "Speedups",
  strategy: "Strategy",
};

const categories = [
  { key: "all", label: "All Drills" },
  { key: "dinking", label: "Dinking" },
  { key: "third_shot", label: "Third Shot" },
  { key: "kitchen_defense", label: "Defense" },
  { key: "resets", label: "Resets" },
  { key: "serves_returns", label: "Serves" },
  { key: "speedups_firefights", label: "Speedups" },
  { key: "strategy", label: "Strategy" },
];

export function PersonalTrainingPlanCard({
  currentPlan,
  completedChallengeIds = [],
  weeklyAttemptCounts = {},
  isSignedIn,
  currentAccountId = null,
  availableChallenges = [],
  rosterPlayers = [],
  currentYear,
  currentWeekNumber,
  lastResults = {},
  personalBests = {},
  recentResultsByChallenge = {},
  isViewingPastPlan = false,
}: PersonalTrainingPlanCardProps) {
  const { year: fallbackYear, weekNumber: fallbackWeek } = getWeekNumberFromDate();
  const planYear = currentPlan?.plan.year ?? currentYear ?? fallbackYear;
  const planWeekNumber = currentPlan?.plan.weekNumber ?? currentWeekNumber ?? fallbackWeek;
  const weekDateStr = formatWeekOf(planYear, planWeekNumber);

  const currentSunday = getSundayFromYearWeek(planYear, planWeekNumber);
  const prevDate = new Date(currentSunday);
  prevDate.setDate(prevDate.getDate() - 7);
  const { year: prevYear, weekNumber: prevWeek } = getWeekNumberFromDate(prevDate);

  const nextDate = new Date(currentSunday);
  nextDate.setDate(nextDate.getDate() + 7);
  const { year: nextYear, weekNumber: nextWeek } = getWeekNumberFromDate(nextDate);

  const router = useRouter();
  const [prevPlanItems, setPrevPlanItems] = useState(currentPlan?.items);
  const [items, setItems] = useState<readonly PersonalTrainingPlanItemRecord[]>(
    () => currentPlan?.items ?? [],
  );
  if (currentPlan?.items !== prevPlanItems) {
    setPrevPlanItems(currentPlan?.items);
    setItems(currentPlan?.items ?? []);
  }
  const [sessionSaveCounts, setSessionSaveCounts] = useState<Record<string, number>>({});
  const [previewIndex, setPreviewIndex] = useState<number | null>(null);
  const [isEditSheetOpen, setIsEditSheetOpen] = useState(false);
  const [pickerSearchQuery, setPickerSearchQuery] = useState("");
  const [pickerCategory, setPickerCategory] = useState("all");
  const [isAddingId, setIsAddingId] = useState<string | null>(null);
  const [isRemovingId, setIsRemovingId] = useState<string | null>(null);
  const [pickerFeedback, setPickerFeedback] = useState<string | null>(null);
  const [isPending, startAddTransition] = useTransition();

  if (!isSignedIn) {
    return (
      <section
        data-testid="personal-training-plan-card"
        className="bg-[#FFFDF7] border-2 border-black rounded-2xl p-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
          <div className="flex items-center gap-2.5">
            <span className="w-7 h-7 rounded-lg bg-[#ccff00] border-2 border-black flex items-center justify-center shrink-0">
              <ZapIcon className="w-4 h-4 text-black" />
            </span>
            <div>
              <span className="text-xs font-bold text-neutral-600 block">
                Week of {weekDateStr}
              </span>
              <h2 className="font-display text-lg sm:text-xl font-black uppercase text-black leading-tight">
                My Training Week
              </h2>
            </div>
          </div>
        </div>

        <p className="text-xs sm:text-sm font-medium text-neutral-700 mb-4 leading-relaxed">
          Sign in to track your training week, record drill scores, and build consistency.
        </p>

        <div>
          <Link
            href="/player-login?returnTo=/training"
            className="inline-flex items-center justify-center text-center w-full min-h-11 py-2.5 px-4 rounded-xl bg-[#ccff00] hover:bg-[#b8eb00] text-black border-2 border-black text-sm font-bold shadow-[2px_2px_0px_0px_#000] active:translate-x-0.5 active:translate-y-0.5 transition-[transform,background-color,box-shadow] touch-manipulation select-none"
          >
            Sign In to Track Week →
          </Link>
        </div>
      </section>
    );
  }

  const completedSet = new Set([
    ...completedChallengeIds,
    ...Object.keys(sessionSaveCounts).filter((id) => (sessionSaveCounts[id] ?? 0) > 0),
  ]);
  const adjustSessionSaves = (challengeId: string, delta: number) => {
    setSessionSaveCounts((prev) => ({
      ...prev,
      [challengeId]: Math.max(0, (prev[challengeId] ?? 0) + delta),
    }));
  };

  const completedCount = items.filter((i) => completedSet.has(i.challengeId)).length;
  const progressPercent = items.length > 0 ? Math.round((completedCount / items.length) * 100) : 0;

  const planTitle = isViewingPastPlan
    ? currentPlan?.plan.title && !isGeneratedPlanTitle(currentPlan.plan.title)
      ? currentPlan.plan.title
      : "Past Training Week"
    : isGeneratedPlanTitle(currentPlan?.plan.title)
    ? "My Training Week"
    : currentPlan?.plan.title ?? "My Training Week";
  const focusNotes = currentPlan?.plan.focusNotes ?? null;

  const visibleAvailableChallenges = availableChallenges.filter((c) => {
    if (pickerCategory !== "all" && c.skillCategory !== pickerCategory) {
      return false;
    }
    if (pickerSearchQuery.trim()) {
      const q = pickerSearchQuery.trim().toLowerCase();
      const catLabel = (categoryLabels[c.skillCategory] ?? c.skillCategory).toLowerCase();
      const inTitle = c.title.toLowerCase().includes(q);
      const inDesc = c.description.toLowerCase().includes(q);
      const inCat = catLabel.includes(q);
      const inLevel = drillSkillLevelSearchText(c.skillLevels).includes(q);
      if (!inTitle && !inDesc && !inCat && !inLevel) return false;
    }
    return true;
  });

  const handleAddDrill = (challenge: ChallengeTemplateRecord) => {
    if (items.some((i) => i.challengeId === challenge.id)) return;
    if (items.length >= 6) {
      setPickerFeedback("Maximum 6 drills per week.");
      setTimeout(() => setPickerFeedback(null), 3000);
      return;
    }

    startAddTransition(async () => {
      setIsAddingId(challenge.id);
      const res = await addDrillToPersonalPlanAction(challenge.id, {
        year: planYear,
        weekNumber: planWeekNumber,
      });
      setIsAddingId(null);

      if (res.ok) {
        setItems((prev) => [
          ...prev,
          {
            id: `ptpi_local_${challenge.id}`,
            planId: res.data.planId,
            challengeId: challenge.id,
            customGoalDescription: null,
            targetBenchmark: null,
            sortOrder: prev.length,
            challenge,
          },
        ]);
        router.refresh();
      } else {
        setPickerFeedback(res.error);
        setTimeout(() => setPickerFeedback(null), 3500);
      }
    });
  };

  const handleRemoveDrill = (challengeId: string) => {
    startAddTransition(async () => {
      setIsRemovingId(challengeId);
      const res = await removeDrillFromPersonalPlanAction(challengeId, {
        year: planYear,
        weekNumber: planWeekNumber,
      });
      setIsRemovingId(null);

      if (res.ok) {
        setItems((prev) => prev.filter((i) => i.challengeId !== challengeId));
        router.refresh();
      } else {
        setPickerFeedback(res.error);
        setTimeout(() => setPickerFeedback(null), 3500);
      }
    });
  };

  return (
    <section
      data-testid="personal-training-plan-card"
      className="bg-[#FFFDF7] border-2 border-black rounded-2xl p-5 space-y-4"
    >
      {/* Top Row: Icon + Title on left, Edit trigger on right */}
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="w-8 h-8 rounded-xl bg-[#ccff00] border-2 border-black flex items-center justify-center shrink-0">
            <TargetIcon className="w-4 h-4 text-black" />
          </span>
          <h2 className="font-display text-xl sm:text-2xl font-black uppercase text-black leading-tight truncate">
            {planTitle}
          </h2>
        </div>

        {availableChallenges.length > 0 && (
          <button
            type="button"
            data-testid="expand-plan-picker-btn"
            aria-label="Edit week drills"
            onClick={() => setIsEditSheetOpen(true)}
            className="inline-flex min-h-10 items-center justify-center px-3.5 py-1.5 rounded-xl bg-white hover:bg-neutral-50 text-black border-2 border-black text-sm font-bold shadow-[2px_2px_0px_0px_#000] active:translate-x-0.5 active:translate-y-0.5 active:shadow-[1px_1px_0px_0px_#000] transition-[transform,background-color,box-shadow] cursor-pointer select-none shrink-0"
          >
            Edit
          </button>
        )}
      </div>

      {/* Sub-row: Week Date on left, < > steppers on right */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm font-bold text-black">
            Week of {weekDateStr}
          </span>
          {isViewingPastPlan && (
            <Link
              href="/training"
              className="inline-flex min-h-9 items-center px-3 py-1 rounded-xl bg-white hover:bg-neutral-100 text-black text-xs font-bold border-2 border-black shadow-[2px_2px_0px_0px_#000] active:translate-x-0.5 active:translate-y-0.5 active:shadow-[1px_1px_0px_0px_#000] transition-[transform,background-color,box-shadow]"
            >
              ← Current Week
            </Link>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          <Link
            href={`/training?year=${prevYear}&week=${prevWeek}`}
            aria-label="Previous training week"
            className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-white border-2 border-black text-black shadow-[2px_2px_0px_0px_#000] hover:bg-neutral-50 active:translate-x-0.5 active:translate-y-0.5 active:shadow-[1px_1px_0px_0px_#000] transition-[transform,background-color,box-shadow]"
          >
            <ChevronLeftIcon className="w-4 h-4" />
          </Link>
          <Link
            href={`/training?year=${nextYear}&week=${nextWeek}`}
            aria-label="Next training week"
            className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-white border-2 border-black text-black shadow-[2px_2px_0px_0px_#000] hover:bg-neutral-50 active:translate-x-0.5 active:translate-y-0.5 active:shadow-[1px_1px_0px_0px_#000] transition-[transform,background-color,box-shadow]"
          >
            <ChevronRightIcon className="w-4 h-4" />
          </Link>
        </div>
      </div>

      {/* Inline Progress Bar */}
      {items.length > 0 && (
        <div className="flex items-center gap-3">
          <div
            role="progressbar"
            aria-valuenow={completedCount}
            aria-valuemin={0}
            aria-valuemax={items.length}
            aria-label={`${completedCount} of ${items.length} drills practiced`}
            className="h-2.5 flex-1 rounded-full bg-neutral-200 border border-black/20 overflow-hidden"
          >
            <div
              className="h-full rounded-full bg-[#ccff00] transition-[width] duration-300"
              style={{ width: `${progressPercent}%` }}
            />
          </div>
          <span className="text-xs sm:text-sm font-bold text-neutral-600 tabular-nums shrink-0">
            {completedCount} / {items.length} practiced
          </span>
        </div>
      )}

      {focusNotes && (
        <p className="text-xs sm:text-sm font-medium text-neutral-800 bg-white p-3 rounded-xl border-2 border-black">
          <span className="font-black text-black">Focus:</span> {focusNotes}
        </p>
      )}

      {/* Drill Rows */}
      {items.length === 0 ? (
        <div className="p-5 rounded-2xl bg-white border-2 border-dashed border-black/30 text-center space-y-2.5">
          <p className="text-sm font-bold text-black">No drills in this week yet</p>
          <p className="text-xs font-medium text-neutral-600 max-w-sm mx-auto">
            Pick up to 6 focus drills to practice this week.
          </p>
          {availableChallenges.length > 0 && (
            <button
              type="button"
              onClick={() => setIsEditSheetOpen(true)}
              className="inline-flex min-h-11 items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-[#ccff00] hover:bg-[#b8eb00] text-black border-2 border-black text-sm font-bold shadow-[2px_2px_0px_0px_#000] active:translate-x-0.5 active:translate-y-0.5 active:shadow-[1px_1px_0px_0px_#000] transition-[transform,background-color,box-shadow] cursor-pointer"
            >
              <PlusIcon className="w-4 h-4" />
              <span>Pick Focus Drills</span>
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-2.5">
          {items.map((item, idx) => {
            const isCompleted = completedSet.has(item.challengeId);
            const title = item.challenge?.title ?? "Drill";
            const targetText =
              item.targetBenchmark != null && item.challenge
                ? `Target: ${formatTargetDisplay({
                    trackingFormat: item.challenge.trackingFormat,
                    target: item.targetBenchmark,
                    scoreUnit: item.challenge.scoreUnit,
                  })}`
                : item.customGoalDescription
                ? `Goal: ${item.customGoalDescription}`
                : item.challenge?.defaultTargetGoal
                ? `Target: ${item.challenge.defaultTargetGoal}`
                : null;
            const attempts =
              (weeklyAttemptCounts[item.challengeId] ?? 0) +
              (sessionSaveCounts[item.challengeId] ?? 0);

            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setPreviewIndex(idx)}
                aria-label={`Open ${title} to log an attempt`}
                className="w-full text-left rounded-2xl border-2 border-black bg-white hover:bg-neutral-50 p-3.5 sm:p-4 flex items-center gap-3.5 shadow-[2px_2px_0px_0px_#000] active:translate-x-0.5 active:translate-y-0.5 active:shadow-[1px_1px_0px_0px_#000] transition-[transform,background-color,box-shadow] cursor-pointer touch-manipulation"
              >
                <span
                  aria-hidden="true"
                  className={`w-6 h-6 rounded-lg border-2 flex items-center justify-center shrink-0 ${
                    isCompleted
                      ? "bg-[#ccff00] border-black text-black"
                      : "bg-white border-neutral-400 text-transparent"
                  }`}
                >
                  <CheckIcon className="w-3.5 h-3.5 stroke-[3]" />
                </span>

                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-bold text-sm sm:text-base text-black leading-snug">
                      {title}
                    </span>
                    {attempts > 0 && (
                      <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-neutral-100 text-neutral-700 border border-black/20 tabular-nums">
                        {attempts}×
                      </span>
                    )}
                  </div>
                  {targetText && (
                    <p className="text-xs sm:text-sm font-medium text-neutral-600 mt-0.5 truncate">
                      {targetText}
                    </p>
                  )}
                </div>

                <ChevronRightIcon className="w-4 h-4 text-neutral-600 shrink-0" />
              </button>
            );
          })}
        </div>
      )}

      {/* Pick Focus Drills Sheet (Bottom Sheet on mobile, centered Modal on desktop) */}
      <BottomSheet
        isOpen={isEditSheetOpen}
        onClose={() => setIsEditSheetOpen(false)}
        desktopVariant="center"
        ariaLabel="Pick Focus Drills"
        dataTestId="pick-focus-drills-sheet"
      >
        <div className="space-y-4">
          {/* Header Row */}
          <div className="flex items-center justify-between gap-2 pr-12">
            <div className="flex items-center gap-2 min-w-0">
              <h2 className="font-display text-xl sm:text-2xl font-black text-black leading-tight truncate">
                Pick Focus Drills
              </h2>
              <span className="px-2.5 py-0.5 rounded-full border-2 border-black bg-white text-xs font-black text-black tabular-nums shrink-0">
                {items.length} / 6
              </span>
            </div>

            <button
              type="button"
              onClick={() => setIsEditSheetOpen(false)}
              className="inline-flex min-h-10 items-center justify-center px-4 py-1.5 rounded-xl bg-black hover:bg-neutral-800 text-[#ccff00] border-2 border-black text-sm font-black cursor-pointer shrink-0 transition-colors"
            >
              Done
            </button>
          </div>

          {pickerFeedback && (
            <p role="status" className="text-xs font-bold text-black bg-[#fde047] border-2 border-black rounded-xl px-3 py-2">
              {pickerFeedback}
            </p>
          )}

          {/* Search Input */}
          <div className="relative">
            <span className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-neutral-600">
              <SearchIcon className="w-4 h-4" />
            </span>
            <input
              type="text"
              value={pickerSearchQuery}
              onChange={(e) => setPickerSearchQuery(e.target.value)}
              placeholder="Search drills..."
              aria-label="Search drills"
              data-testid="picker-drill-search-input"
              className="w-full pl-10 pr-9 py-2.5 bg-white border-2 border-black rounded-xl text-sm font-bold text-black placeholder:text-neutral-500 focus:outline-none focus:ring-2 focus:ring-black"
            />
            {pickerSearchQuery && (
              <button
                type="button"
                onClick={() => setPickerSearchQuery("")}
                aria-label="Clear drill search"
                className="absolute inset-y-0 right-0 pr-3 flex items-center text-neutral-600 hover:text-black cursor-pointer"
              >
                <XIcon className="w-4 h-4" />
              </button>
            )}
          </div>

          {/* Horizontal Category Filter Pills */}
          <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
            {categories.map((cat) => {
              const isActive = pickerCategory === cat.key;
              return (
                <button
                  key={cat.key}
                  type="button"
                  onClick={() => setPickerCategory(cat.key)}
                  className={`px-3.5 py-1.5 rounded-full text-xs sm:text-sm font-bold border-2 border-black whitespace-nowrap shrink-0 transition-colors cursor-pointer select-none ${
                    isActive
                      ? "bg-black text-[#ccff00]"
                      : "bg-white text-black hover:bg-neutral-100"
                  }`}
                >
                  {cat.label}
                </button>
              );
            })}
          </div>

          {/* Drill List */}
          {visibleAvailableChallenges.length === 0 ? (
            <div className="p-5 text-center rounded-2xl bg-white border-2 border-black space-y-2">
              <p className="text-sm font-bold text-black">No matching drills found</p>
              <p className="text-xs font-medium text-neutral-600">
                Try adjusting your search or category filter.
              </p>
              {(pickerSearchQuery || pickerCategory !== "all") && (
                <button
                  type="button"
                  onClick={() => {
                    setPickerSearchQuery("");
                    setPickerCategory("all");
                  }}
                  className="inline-flex min-h-10 items-center px-3.5 py-1.5 rounded-xl border-2 border-black bg-[#ccff00] hover:bg-[#b8eb00] text-black text-xs font-bold shadow-[2px_2px_0px_0px_#000] cursor-pointer"
                >
                  Clear Filters
                </button>
              )}
            </div>
          ) : (
            <div className="space-y-2.5 max-h-[50vh] overflow-y-auto pr-0.5">
              {visibleAvailableChallenges.map((challenge) => {
                const inPlan = items.some((i) => i.challengeId === challenge.id);
                const isBusy = isAddingId === challenge.id || isRemovingId === challenge.id;
                const isLimitReached = items.length >= 6 && !inPlan;

                return (
                  <div
                    key={challenge.id}
                    className={`rounded-2xl border-2 border-black p-3.5 flex items-center justify-between gap-3 transition-colors ${
                      inPlan ? "bg-[#ccff00]/25" : "bg-white"
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <h3 className="font-bold text-sm sm:text-base text-black leading-snug">
                        {challenge.title}
                      </h3>
                      <span className="text-xs font-semibold text-neutral-600 block mt-0.5">
                        {categoryLabels[challenge.skillCategory] ?? challenge.skillCategory}
                      </span>
                    </div>

                    <button
                      type="button"
                      disabled={isBusy || isPending || isLimitReached}
                      onClick={() => {
                        if (inPlan) {
                          handleRemoveDrill(challenge.id);
                        } else {
                          handleAddDrill(challenge);
                        }
                      }}
                      aria-label={
                        inPlan
                          ? `Remove ${challenge.title} from week`
                          : `Add ${challenge.title} to week`
                      }
                      className={`w-10 h-10 rounded-full border-2 border-black flex items-center justify-center shrink-0 transition-colors ${
                        inPlan
                          ? "bg-[#ccff00] hover:bg-[#b8eb00] text-black cursor-pointer"
                          : isLimitReached
                          ? "bg-neutral-100 text-neutral-400 border-neutral-300 cursor-not-allowed"
                          : "bg-white hover:bg-[#ccff00] text-black cursor-pointer"
                      }`}
                    >
                      {inPlan ? (
                        <CheckIcon className="w-4 h-4 stroke-[3]" />
                      ) : (
                        <PlusIcon className="w-4 h-4 stroke-[2.5]" />
                      )}
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </BottomSheet>

      <DrillPreviewDrawer
        isOpen={previewIndex !== null}
        onClose={() => setPreviewIndex(null)}
        drills={items
          .filter(
            (i): i is PersonalTrainingPlanItemRecord & { challenge: ChallengeTemplateRecord } =>
              Boolean(i.challenge),
          )
          .map((i) => ({
            challenge: i.challenge,
            targetBenchmark: i.targetBenchmark ?? null,
            customGoalDescription: i.customGoalDescription ?? null,
          }))}
        activeIndex={previewIndex ?? 0}
        onSelectIndex={(idx) => setPreviewIndex(idx)}
        personalBests={personalBests}
        recentResultsByChallenge={recentResultsByChallenge}
        lastResults={lastResults}
        rosterPlayers={rosterPlayers}
        currentUserId={currentAccountId ?? (isSignedIn ? "signed-in" : null)}
        onResultSaved={(challengeId) => adjustSessionSaves(challengeId, 1)}
        onResultUndone={(challengeId) => adjustSessionSaves(challengeId, -1)}
      />
    </section>
  );
}
