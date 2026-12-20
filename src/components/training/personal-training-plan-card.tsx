"use client";

import React, { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  addDrillToPersonalPlanAction,
  removeDrillFromPersonalPlanAction,
  updatePersonalPlanItemBenchmarkAction,
} from "@/app/actions/training";
import type {
  PersonalTrainingPlanRecord,
  PersonalTrainingPlanItemRecord,
  ChallengeTemplateRecord,
  TrainingResultRecord,
} from "@/lib/domain/types";
import { formatTargetDisplay, formatWeekOf, getWeekNumberFromDate, getSundayFromYearWeek } from "@/lib/domain/training-calculator";
import { drillSkillLevelSearchText } from "@/lib/domain/drill-skill-levels";
import {
  TargetIcon,
  CheckIcon,
  ZapIcon,
  SearchIcon,
  XIcon,
  CalendarIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
} from "@/components/ui/icons";
import { type RosterPlayerOption } from "@/components/training/inline-result-logger";
import { DrillPreviewDrawer, type DrawerDrillEntry } from "@/components/training/drill-preview-drawer";
import { PlanProgress, isGeneratedPlanTitle } from "@/components/training/plan-progress";
import { PastPlansModal, type PastPlanSummary } from "@/components/training/past-plans-modal";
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
  /** All personal plans for this account to browse past plans. */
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
  pastPlans = [],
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
  // Attempts saved in this view (per drill) that haven't been undone.
  const [sessionSaveCounts, setSessionSaveCounts] = useState<Record<string, number>>({});
  const [previewIndex, setPreviewIndex] = useState<number | null>(null);
  const [isEditMode, setIsEditMode] = useState(false);
  const [isPastPlansModalOpen, setIsPastPlansModalOpen] = useState(false);
  const [pickerSearchQuery, setPickerSearchQuery] = useState("");
  const [pickerCategory, setPickerCategory] = useState("all");
  const [isAddingId, setIsAddingId] = useState<string | null>(null);
  const [isRemovingId, setIsRemovingId] = useState<string | null>(null);
  const [editingBenchmarkItemId, setEditingBenchmarkItemId] = useState<string | null>(null);
  const [benchmarkInputValue, setBenchmarkInputValue] = useState<string>("");
  const [isSavingBenchmark, setIsSavingBenchmark] = useState<boolean>(false);
  const [pickerFeedback, setPickerFeedback] = useState<string | null>(null);
  const [isPending, startAddTransition] = useTransition();

  if (!isSignedIn) {
    return (
      <section
        data-testid="personal-training-plan-card"
        className="bg-[#FFFDF7] border-2 border-black rounded-2xl p-4 sm:p-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
          <div className="flex items-center gap-2">
            <span className="w-6 h-6 rounded-md bg-[#ccff00] border-2 border-black flex items-center justify-center shrink-0">
              <ZapIcon className="w-3.5 h-3.5 text-black" />
            </span>
            <div>
              <span className="text-xs font-bold text-neutral-600 block">
                Week of {weekDateStr}
              </span>
              <h2 className="font-subtitle text-sm sm:text-base font-extrabold text-black leading-tight">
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
            className="inline-flex items-center justify-center text-center w-full min-h-[44px] py-2.5 px-4 rounded-xl bg-[#ccff00] hover:bg-[#b8eb00] text-black border-2 border-black text-sm font-bold shadow-[2px_2px_0px_0px_#000] active:translate-x-0.5 active:translate-y-0.5 transition-[transform,background-color,box-shadow,border-color,color,opacity] touch-manipulation select-none"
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
        setPickerFeedback("Drill added! ✓");
        router.refresh();
        setTimeout(() => setPickerFeedback(null), 3000);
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
        setPickerFeedback("Drill removed ✕");
        router.refresh();
        setTimeout(() => setPickerFeedback(null), 3000);
      } else {
        setPickerFeedback(res.error);
        setTimeout(() => setPickerFeedback(null), 3500);
      }
    });
  };

  const handleSaveBenchmark = (challengeId: string, valueStr: string) => {
    const trimmed = valueStr.trim();
    const parsed = trimmed === "" ? null : Number(trimmed);
    if (parsed !== null && (isNaN(parsed) || parsed < 0)) {
      setPickerFeedback("Target benchmark must be a positive number.");
      setTimeout(() => setPickerFeedback(null), 3500);
      return;
    }

    startAddTransition(async () => {
      setIsSavingBenchmark(true);
      const res = await updatePersonalPlanItemBenchmarkAction({
        challengeId,
        targetBenchmark: parsed,
        year: planYear,
        weekNumber: planWeekNumber,
      });
      setIsSavingBenchmark(false);

      if (res.ok) {
        setItems((prev) =>
          prev.map((i) => (i.challengeId === challengeId ? { ...i, targetBenchmark: parsed } : i)),
        );
        setEditingBenchmarkItemId(null);
        setPickerFeedback("Target saved! ✓");
        router.refresh();
        setTimeout(() => setPickerFeedback(null), 3000);
      } else {
        setPickerFeedback(res.error);
        setTimeout(() => setPickerFeedback(null), 3500);
      }
    });
  };

  return (
    <section
      data-testid="personal-training-plan-card"
      className="bg-[#FFFDF7] border-2 border-black rounded-2xl p-4 sm:p-5"
    >
      <div className="flex flex-col gap-2.5 mb-3.5">
        {/* Main Title Row: Icon + Title on left, Past Plans button on right */}
        <div className="flex items-center justify-between gap-2.5">
          <div className="flex items-center gap-2 min-w-0">
            <span className="w-6 h-6 rounded-md bg-[#ccff00] border-2 border-black flex items-center justify-center shrink-0">
              <TargetIcon className="w-3.5 h-3.5 text-black" />
            </span>
            <h2 className="font-subtitle text-sm sm:text-base font-extrabold text-black leading-tight truncate">
              {planTitle}
            </h2>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              data-testid="past-plans-btn"
              onClick={() => setIsPastPlansModalOpen(true)}
              aria-label="Past Weeks"
              className="inline-flex min-h-10 items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white hover:bg-neutral-50 text-black border-2 border-black text-xs font-bold shadow-[2px_2px_0px_0px_#000] active:translate-x-0.5 active:translate-y-0.5 active:shadow-[1px_1px_0px_0px_#000] transition-[transform,background-color,box-shadow] select-none cursor-pointer"
            >
              <CalendarIcon className="w-3.5 h-3.5 text-black" />
              <span>Past Weeks</span>
              {pastPlans.length > 0 && (
                <span className="ml-0.5 px-1.5 py-0.5 rounded-full bg-[#ccff00] border border-black text-[10px] font-black leading-none">
                  {pastPlans.length}
                </span>
              )}
            </button>
          </div>
        </div>

        {/* Sub-row: Week Date & Week Stepper / Current Week */}
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-black/10">
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold text-neutral-600 block">
              Week of {weekDateStr}
            </span>
            <div className="flex items-center bg-white border-2 border-black rounded-xl overflow-hidden shadow-[2px_2px_0px_0px_#000]">
              <Link
                href={`/training?year=${prevYear}&week=${prevWeek}`}
                aria-label="Previous training week"
                className="min-h-9 w-9 hover:bg-neutral-100 text-black border-r-2 border-black flex items-center justify-center transition-colors"
              >
                <ChevronLeftIcon className="w-3.5 h-3.5" />
              </Link>
              <Link
                href={`/training?year=${nextYear}&week=${nextWeek}`}
                aria-label="Next training week"
                className="min-h-9 w-9 hover:bg-neutral-100 text-black flex items-center justify-center transition-colors"
              >
                <ChevronRightIcon className="w-3.5 h-3.5" />
              </Link>
            </div>
          </div>
          {isViewingPastPlan && (
            <Link
              href="/training"
              className="inline-flex min-h-9 items-center px-3 py-1 rounded-xl bg-white hover:bg-neutral-100 text-black text-xs font-bold border-2 border-black shadow-[2px_2px_0px_0px_#000] active:translate-x-0.5 active:translate-y-0.5 active:shadow-[1px_1px_0px_0px_#000] transition-[transform,background-color,box-shadow]"
            >
              ← Current Week
            </Link>
          )}
        </div>
      </div>

      {focusNotes && (
        <p className="text-xs font-medium text-neutral-700 mb-3 bg-neutral-50 p-2.5 rounded-xl border border-black/10">
          🎯 {focusNotes}
        </p>
      )}

      {items.length > 0 ? (
        <div className="mb-3.5">
          <PlanProgress completed={completedCount} total={items.length} />
        </div>
      ) : (
        <div className="p-4 rounded-xl bg-neutral-50/80 border border-dashed border-black/20 text-center space-y-1 mb-3.5">
          <p className="text-sm font-bold text-neutral-800">No drills added</p>
          <p className="text-xs font-medium text-neutral-500 max-w-sm mx-auto">
            Add up to 6 drills to track for this week.
          </p>
        </div>
      )}

      {/* Challenge List Items: clean list separated by subtle dividers */}
      {items.length > 0 && (
        <div className="rounded-xl border-2 border-black bg-white divide-y divide-black/15 overflow-hidden mb-3.5">
          {items.map((item) => {
            const baseAttempts = weeklyAttemptCounts[item.challengeId] ?? (completedSet.has(item.challengeId) ? 1 : 0);
            const attemptCount = Math.max(0, (weeklyAttemptCounts[item.challengeId] !== undefined ? baseAttempts + (sessionSaveCounts[item.challengeId] ?? 0) : completedSet.has(item.challengeId) ? Math.max(1, sessionSaveCounts[item.challengeId] ?? 0) : 0));
            const isPracticed = attemptCount > 0;
            const isEditingBenchmark = isEditMode && editingBenchmarkItemId === item.id;
            const isRemovingThis = isRemovingId === item.challengeId;
            const targetValue = item.targetBenchmark ?? item.challenge?.defaultTargetGoal ?? null;
            const targetText =
              item.customGoalDescription ??
              (targetValue != null && item.challenge
                ? `Target: ${formatTargetDisplay({
                    trackingFormat: item.challenge.trackingFormat,
                    target: targetValue,
                    scoreUnit: item.challenge.scoreUnit,
                  })}`
                : item.challenge?.scoreUnit
                ? `Target: ${item.challenge.scoreUnit}`
                : "Set target");

            const drawerDrills: DrawerDrillEntry[] = items
              .filter((i): i is PersonalTrainingPlanItemRecord & { challenge: ChallengeTemplateRecord } => Boolean(i.challenge))
              .map((i) => ({
                challenge: i.challenge,
                targetBenchmark: i.targetBenchmark ?? null,
                customGoalDescription: i.customGoalDescription ?? null,
              }));
            const drawerIndex = drawerDrills.findIndex((d) => d.challenge.id === item.challengeId);

            const renderBenchmarkDisplay = () => {
              if (!isEditMode) {
                return (
                  <span className="text-xs font-medium text-neutral-500 truncate max-w-[180px] sm:max-w-[220px] inline-block">
                    {targetText}
                  </span>
                );
              }

              if (isEditingBenchmark) {
                return (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      handleSaveBenchmark(item.challengeId, benchmarkInputValue);
                    }}
                    className="inline-flex items-center gap-1 my-0.5"
                  >
                    <input
                      type="number"
                      inputMode={item.challenge?.trackingFormat === "timed" ? "decimal" : "numeric"}
                      pattern={item.challenge?.trackingFormat === "timed" ? undefined : "[0-9]*"}
                      min="0"
                      step="any"
                      autoFocus
                      value={benchmarkInputValue}
                      onChange={(e) => setBenchmarkInputValue(e.target.value)}
                      placeholder={item.challenge?.trackingFormat === "accuracy" ? "%" : item.challenge?.scoreUnit ?? "Target"}
                      aria-label={`Target benchmark for ${item.challenge?.title ?? "drill"}`}
                      className="w-16 h-7 px-1.5 text-xs font-bold border-2 border-black rounded-lg bg-white focus:outline-none"
                    />
                    <button
                      type="submit"
                      disabled={isSavingBenchmark}
                      title="Save target"
                      aria-label="Save target"
                      className="relative w-8 h-8 flex items-center justify-center rounded-lg bg-[#ccff00] hover:bg-[#b8eb00] border border-black text-black text-xs font-bold cursor-pointer transition-colors before:absolute before:-inset-1.5 before:content-['']"
                    >
                      <CheckIcon className="w-3.5 h-3.5 stroke-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingBenchmarkItemId(null)}
                      title="Cancel"
                      aria-label="Cancel"
                      className="relative w-8 h-8 flex items-center justify-center rounded-lg bg-white hover:bg-neutral-100 border border-black/30 text-neutral-600 hover:text-black text-xs font-bold cursor-pointer transition-colors before:absolute before:-inset-1.5 before:content-['']"
                    >
                      <XIcon className="w-3 h-3" />
                    </button>
                  </form>
                );
              }

              return (
                <button
                  type="button"
                  onClick={() => {
                    setEditingBenchmarkItemId(item.id);
                    setBenchmarkInputValue(
                      item.targetBenchmark != null
                        ? String(item.targetBenchmark)
                        : item.challenge?.defaultTargetGoal != null
                        ? String(item.challenge.defaultTargetGoal)
                        : "",
                    );
                  }}
                  title="Click to edit target benchmark"
                  aria-label={`Edit target benchmark for ${item.challenge?.title ?? "drill"}`}
                  className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md border border-dashed border-black/25 hover:border-black hover:bg-neutral-100 text-xs font-medium text-neutral-600 hover:text-black transition-colors cursor-pointer text-left"
                >
                  <span className="truncate max-w-[180px] sm:max-w-[220px]">{targetText}</span>
                  <span className="text-[10px] text-neutral-400">✎</span>
                </button>
              );
            };

            const rowContent = (
              <div className="flex items-start justify-between gap-2.5">
                <div className="flex items-start gap-2.5 min-w-0 flex-1">
                  <span
                    className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 mt-0.5 ${
                      isPracticed
                        ? "bg-[#ccff00] border-black/50 text-black"
                        : "border-black/20 bg-neutral-100 text-transparent"
                    }`}
                    aria-label={isPracticed ? `${attemptCount} attempts this week` : "No attempts this week"}
                  >
                    {isPracticed && <CheckIcon className="w-3.5 h-3.5 stroke-3" />}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold break-words leading-snug text-black">
                        {item.challenge?.title ?? "Drill"}
                      </span>
                      {isPracticed && (
                        <span className="text-[11px] font-bold text-neutral-600 bg-neutral-100 px-1.5 py-0.5 rounded border border-black/10">
                          {attemptCount} {attemptCount === 1 ? "attempt" : "attempts"}
                        </span>
                      )}
                    </div>
                    <div className="mt-1 md:hidden">
                      {renderBenchmarkDisplay()}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2 sm:gap-2.5 shrink-0 mt-0.5">
                  <div className="hidden md:inline-block">
                    {renderBenchmarkDisplay()}
                  </div>

                  {isEditMode ? (
                    <button
                      type="button"
                      disabled={isPending || isRemovingThis}
                      onClick={() => handleRemoveDrill(item.challengeId)}
                      aria-label={`Remove ${item.challenge?.title ?? "drill"} from plan`}
                      title="Remove drill from weekly plan"
                      className="w-8 h-8 rounded-xl border-2 border-black hover:bg-rose-50 text-neutral-600 hover:text-rose-700 flex items-center justify-center transition-colors cursor-pointer shrink-0 disabled:opacity-40"
                    >
                      <XIcon className="w-3.5 h-3.5" />
                    </button>
                  ) : item.challenge ? (
                    <span
                      aria-hidden="true"
                      className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg text-neutral-400 flex items-center justify-center shrink-0"
                    >
                      <ChevronRightIcon className="w-4 h-4" />
                    </span>
                  ) : null}
                </div>
              </div>
            );

            if (!isEditMode && item.challenge) {
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setPreviewIndex(drawerIndex >= 0 ? drawerIndex : 0)}
                  aria-label={`Open ${item.challenge.title}`}
                  className="w-full text-left p-3 sm:p-3.5 transition-colors bg-white hover:bg-neutral-50 active:bg-neutral-100 cursor-pointer touch-manipulation block"
                >
                  {rowContent}
                </button>
              );
            }

            return (
              <div
                key={item.id}
                className="p-3 sm:p-3.5 transition-colors bg-white"
              >
                {rowContent}
              </div>
            );
          })}
        </div>
      )}

      {/* Expandable Drill Picker right inside the card when Edit Plan is active */}
      {isEditMode && availableChallenges.length > 0 && (
        <div className="mb-4 p-3.5 sm:p-4 rounded-2xl bg-neutral-100 border-2 border-black space-y-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold text-black">
              Pick Focus Drills for This Week ({items.length}/6)
            </span>
          </div>

          {/* Search Drills Input */}
          <div className="relative">
            <span className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-neutral-600">
              <SearchIcon className="w-4 h-4" />
            </span>
            <input
              type="text"
              value={pickerSearchQuery}
              onChange={(e) => setPickerSearchQuery(e.target.value)}
              placeholder="Search drills by name or skill..."
              aria-label="Search drills"
              data-testid="picker-drill-search-input"
              className="w-full pl-9 pr-8 py-2 bg-white border-2 border-black rounded-xl text-xs sm:text-sm font-bold text-black placeholder-neutral-400 shadow-[2px_2px_0px_0px_#000] focus:outline-none focus:shadow-[4px_4px_0px_0px_#000] transition-shadow"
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

          {/* Category Filter Pills */}
          <div className="flex flex-wrap items-center gap-1.5">
            {categories.map((cat) => {
              const isActive = pickerCategory === cat.key;
              return (
                <button
                  key={cat.key}
                  type="button"
                  onClick={() => setPickerCategory(cat.key)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-[transform,background-color,box-shadow,border-color,color,opacity] border-2 select-none active:translate-x-[1px] active:translate-y-[1px] cursor-pointer ${
                    isActive
                      ? "bg-black text-[#ccff00] border-black shadow-[1.5px_1.5px_0px_0px_#000]"
                      : "bg-white hover:bg-neutral-50 text-neutral-800 border-black shadow-[1.5px_1.5px_0px_0px_#000]"
                  }`}
                >
                  {cat.label}
                </button>
              );
            })}
          </div>

          {visibleAvailableChallenges.length === 0 ? (
            <div className="p-4 text-center rounded-xl bg-white border-2 border-black space-y-1.5">
              <p className="text-xs font-bold text-black">No matching drills found</p>
              <p className="text-xs font-medium text-neutral-600">Try adjusting your search terms or category filter.</p>
              {(pickerSearchQuery || pickerCategory !== "all") && (
                <button
                  type="button"
                  onClick={() => {
                    setPickerSearchQuery("");
                    setPickerCategory("all");
                  }}
                  className="mt-1 px-3 py-1 rounded-lg border-2 border-black bg-[#ccff00] hover:bg-[#b8eb00] text-black text-xs font-bold shadow-[1.5px_1.5px_0px_0px_#000] active:translate-x-[1px] active:translate-y-[1px] transition-colors cursor-pointer"
                >
                  Clear Filters
                </button>
              )}
            </div>
          ) : (
            <div className="grid sm:grid-cols-2 gap-2 max-h-72 overflow-y-auto pr-1">
              {visibleAvailableChallenges.map((challenge) => {
                const inPlan = items.some((i) => i.challengeId === challenge.id);
                const isAddingThis = isAddingId === challenge.id;

                return (
                  <div
                    key={challenge.id}
                    className="bg-white p-2.5 rounded-xl border border-black flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0 flex-1">
                      <span className="text-xs font-bold text-neutral-600 block">
                        {categoryLabels[challenge.skillCategory] ?? challenge.skillCategory}
                      </span>
                      <h4 className="font-display text-xs font-black uppercase text-black break-words leading-tight">
                        {challenge.title}
                      </h4>
                    </div>

                    <button
                      type="button"
                      disabled={isAddingThis || isRemovingId === challenge.id || isPending || (items.length >= 6 && !inPlan)}
                      onClick={() => {
                        if (inPlan) {
                          handleRemoveDrill(challenge.id);
                        } else {
                          handleAddDrill(challenge);
                        }
                      }}
                      className={`px-3 py-1.5 rounded-xl border-2 border-black text-sm font-bold shadow-[2px_2px_0px_0px_#000] transition-colors shrink-0 ${
                        inPlan
                          ? "bg-white hover:bg-neutral-100 text-black cursor-pointer active:translate-x-[1px] active:translate-y-[1px]"
                          : items.length >= 6
                          ? "bg-neutral-100 text-neutral-600 border-neutral-300 cursor-not-allowed shadow-none"
                          : "bg-[#ccff00] text-black hover:bg-[#b8eb00] cursor-pointer active:translate-x-[1px] active:translate-y-[1px]"
                      }`}
                      title={
                        inPlan
                          ? "In training week — click to remove"
                          : "Add this drill to your training week"
                      }
                    >
                      {inPlan
                        ? isRemovingId === challenge.id
                          ? "..."
                          : "In Week ✓"
                        : isAddingThis
                        ? "..."
                        : "+ Add"}
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Action buttons: Edit Week toggles drill picker, target editing, and drill removal */}
      <div className="pt-1 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <button
            type="button"
            data-testid="expand-plan-picker-btn"
            aria-expanded={isEditMode}
            onClick={() => {
              setIsEditMode((prev) => {
                if (prev) setEditingBenchmarkItemId(null);
                return !prev;
              });
            }}
            className={`min-h-[40px] px-3.5 py-1.5 rounded-xl text-xs sm:text-sm font-bold transition-[transform,background-color,box-shadow,border-color,color,opacity] cursor-pointer select-none ${
              items.length === 0 && !isEditMode
                ? "bg-[#ccff00] hover:bg-[#b8eb00] text-black border border-black shadow-[2px_2px_0px_0px_#000] active:translate-x-0.5 active:translate-y-0.5"
                : "bg-white hover:bg-neutral-50 text-black border-2 border-black shadow-[2px_2px_0px_0px_#000]"
            }`}
          >
            {isEditMode ? "Done Editing" : "Edit Week"}
          </button>

          {pickerFeedback && (
            <span className="text-xs font-bold text-neutral-700 motion-safe:animate-pulse ml-1">
              {pickerFeedback}
            </span>
          )}
        </div>
      </div>

      <PastPlansModal
        isOpen={isPastPlansModalOpen}
        onClose={() => setIsPastPlansModalOpen(false)}
        pastPlans={pastPlans}
      />

      <DrillPreviewDrawer
        isOpen={previewIndex !== null}
        onClose={() => setPreviewIndex(null)}
        drills={items
          .filter((i): i is PersonalTrainingPlanItemRecord & { challenge: ChallengeTemplateRecord } => Boolean(i.challenge))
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
