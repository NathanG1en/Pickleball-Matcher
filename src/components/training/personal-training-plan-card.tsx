"use client";

import React, { useEffect, useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  addDrillToPersonalPlanAction,
  copyPreviousPersonalWeekAction,
  removeDrillFromPersonalPlanAction,
} from "@/app/actions/training";
import type {
  PersonalTrainingPlanRecord,
  PersonalTrainingPlanItemRecord,
  ChallengeTemplateRecord,
  TrainingResultRecord,
} from "@/lib/domain/types";
import {
  calculateWeeklyDrillXp,
  didHitTarget,
  formatTargetDisplay,
  formatWeekOf,
  formatWeekRangeShort,
  getWeekNumberFromDate,
  getWeekRange,
  getSundayFromYearWeek,
  type WeeklyDrillBonusSummary,
} from "@/lib/domain/training-calculator";
import { drillSkillLevelSearchText } from "@/lib/domain/drill-skill-levels";
import {
  TargetIcon,
  BullseyeIcon,
  CheckIcon,
  ZapIcon,
  InfoIcon,
  PlusIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
} from "@/components/ui/icons";
import { PickleballMedal } from "@/components/training/pickleball-medal";
import { BottomSheet } from "@/components/ui/bottom-sheet";
import { Button } from "@/components/ui/button";
import { DividedList, DividedListRow } from "@/components/ui/divided-list";
import { SearchBar } from "@/components/ui/search-bar";
import { type RosterPlayerOption } from "@/components/training/inline-result-logger";
import { DrillPreviewDrawer } from "@/components/training/drill-preview-drawer";
import { RellyMascot } from "@/components/ui/relly-mascot";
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
  /** XP earned per challenge in this training week (computed via calculateAttemptPoints). */
  readonly weeklyDrillXp?: Readonly<Record<string, number>>;
  /** Bonus tags hit per challenge in this training week (Target / PB). */
  readonly weeklyDrillBonuses?: Readonly<Record<string, WeeklyDrillBonusSummary>>;
  readonly isSignedIn: boolean;
  readonly currentAccountId?: string | null;
  readonly availableChallenges?: readonly ChallengeTemplateRecord[];
  readonly rosterPlayers?: readonly RosterPlayerOption[];
  readonly currentYear?: number;
  readonly currentWeekNumber?: number;
  /** Actual current calendar training week (used for "Current Week →" return without page refresh). */
  readonly todayYear?: number;
  readonly todayWeekNumber?: number;
  /** Most recent result per drill id, shown as "Last time" in the logger. */
  readonly lastResults?: Readonly<Record<string, LastResultSummary>>;
  /** Personal best metric per drill id, shown in the drill preview drawer. */
  readonly personalBests?: Readonly<Record<string, number>>;
  /** Recent results per drill id, shown in the drill preview drawer. */
  readonly recentResultsByChallenge?: Readonly<Record<string, readonly TrainingResultRecord[]>>;
  /** All personal plans for this account (enables instant client-side week switching). */
  readonly pastPlans?: readonly PastPlanSummary[];
  /** Slim account results for computing completion/XP/bonuses when switching weeks in-place. */
  readonly accountResults?: readonly {
    readonly challengeId: string;
    readonly metricValue: number;
    readonly recordedAt: Date | string;
  }[];
  /** Whether the card is currently displaying a past plan (not current week). */
  readonly isViewingPastPlan?: boolean;
}

const categoryLabels: Record<string, string> = {
  dinking: "Dinking",
  third_shot: "Third Shot",
  serving: "Serving",
  volleys: "Volleys",
  resets: "Resets",
  conditioning: "Conditioning",
  strategy: "Strategy",
};

const ALL_PICKER_CATEGORIES: readonly { readonly key: string; readonly label: string }[] = [
  { key: "dinking", label: "Dinking" },
  { key: "third_shot", label: "Third Shot" },
  { key: "serving", label: "Serving" },
  { key: "volleys", label: "Volleys" },
  { key: "resets", label: "Resets" },
  { key: "conditioning", label: "Conditioning" },
  { key: "strategy", label: "Strategy" },
];

export function PersonalTrainingPlanCard({
  currentPlan,
  completedChallengeIds = [],
  weeklyDrillXp = {},
  weeklyDrillBonuses = {},
  isSignedIn,
  currentAccountId = null,
  availableChallenges = [],
  rosterPlayers = [],
  currentYear,
  currentWeekNumber,
  todayYear,
  todayWeekNumber,
  lastResults = {},
  personalBests = {},
  recentResultsByChallenge = {},
  pastPlans = [],
  accountResults,
  isViewingPastPlan = false,
}: PersonalTrainingPlanCardProps) {
  const { year: fallbackYear, weekNumber: fallbackWeek } = getWeekNumberFromDate();
  const initialYear = currentPlan?.plan.year ?? currentYear ?? fallbackYear;
  const initialWeekNumber = currentPlan?.plan.weekNumber ?? currentWeekNumber ?? fallbackWeek;
  const actualTodayYear = todayYear ?? fallbackYear;
  const actualTodayWeek = todayWeekNumber ?? fallbackWeek;

  const [selectedWeek, setSelectedWeek] = useState<{
    readonly year: number;
    readonly weekNumber: number;
  }>({ year: initialYear, weekNumber: initialWeekNumber });

  const planYear = selectedWeek.year;
  const planWeekNumber = selectedWeek.weekNumber;
  const planKey = `${planYear}-${planWeekNumber}`;
  const initialPlanKey = `${initialYear}-${initialWeekNumber}`;
  const isOnInitialWeek = planKey === initialPlanKey;

  const weekDateStr = formatWeekOf(planYear, planWeekNumber);
  const weekRangeStr = formatWeekRangeShort(planYear, planWeekNumber);

  const currentSunday = getSundayFromYearWeek(planYear, planWeekNumber);
  const prevDate = new Date(currentSunday);
  prevDate.setDate(prevDate.getDate() - 7);
  const { year: prevYear, weekNumber: prevWeek } = getWeekNumberFromDate(prevDate);

  const nextDate = new Date(currentSunday);
  nextDate.setDate(nextDate.getDate() + 7);
  const { year: nextYear, weekNumber: nextWeek } = getWeekNumberFromDate(nextDate);

  const router = useRouter();
  const [localItemsByWeek, setLocalItemsByWeek] = useState<
    Record<string, readonly PersonalTrainingPlanItemRecord[]>
  >({});
  const [sessionSaveCountsByWeek, setSessionSaveCountsByWeek] = useState<
    Record<string, Record<string, number>>
  >({});
  const [sessionEarnedXpByWeek, setSessionEarnedXpByWeek] = useState<
    Record<string, Record<string, number>>
  >({});
  const [sessionBonusesByWeek, setSessionBonusesByWeek] = useState<
    Record<string, Record<string, { readonly hitTarget: boolean; readonly hitPb: boolean }>>
  >({});
  const [previewIndex, setPreviewIndex] = useState<number | null>(null);
  const [isEditSheetOpen, setIsEditSheetOpen] = useState(false);
  const [pickerSearchQuery, setPickerSearchQuery] = useState("");
  const [pickerCategory, setPickerCategory] = useState("all");
  const [isAddingId, setIsAddingId] = useState<string | null>(null);
  const [isRemovingId, setIsRemovingId] = useState<string | null>(null);
  const [isCopyingLastWeek, setIsCopyingLastWeek] = useState(false);
  const [pickerFeedback, setPickerFeedback] = useState<string | null>(null);
  const [showXpBreakdown, setShowXpBreakdown] = useState(false);
  const [isPending, startAddTransition] = useTransition();

  const selectWeek = (year: number, weekNumber: number) => {
    setSelectedWeek({ year, weekNumber });
    setPreviewIndex(null);
    setShowXpBreakdown(false);
    setPickerFeedback(null);
    if (typeof window !== "undefined") {
      const url = new URL(window.location.href);
      if (year === actualTodayYear && weekNumber === actualTodayWeek) {
        url.searchParams.delete("year");
        url.searchParams.delete("week");
      } else {
        url.searchParams.set("year", String(year));
        url.searchParams.set("week", String(weekNumber));
      }
      window.history.replaceState(null, "", `${url.pathname}${url.search}${url.hash}`);
    }
  };

  // Resolve active week's plan from pastPlans (or initial currentPlan) + any optimistic local edits.
  const matchedPastPlan = useMemo(
    () => pastPlans.find((p) => p.plan.year === planYear && p.plan.weekNumber === planWeekNumber) ?? null,
    [pastPlans, planYear, planWeekNumber],
  );
  const activePlan = useMemo(
    () =>
      isOnInitialWeek
        ? currentPlan ?? (matchedPastPlan ? { plan: matchedPastPlan.plan, items: matchedPastPlan.items } : null)
        : matchedPastPlan
        ? { plan: matchedPastPlan.plan, items: matchedPastPlan.items }
        : null,
    [isOnInitialWeek, currentPlan, matchedPastPlan],
  );

  const challengeById = useMemo(
    () => new Map(availableChallenges.map((c) => [c.id, c])),
    [availableChallenges],
  );

  const serverItemsForWeek = useMemo<readonly PersonalTrainingPlanItemRecord[]>(() => {
    const raw = activePlan?.items ?? [];
    return raw.map((item) => ({
      ...item,
      challenge: item.challenge ?? challengeById.get(item.challengeId),
    }));
  }, [activePlan, challengeById]);

  const items = localItemsByWeek[planKey] ?? serverItemsForWeek;
  const setItemsForCurrentWeek = (
    updater:
      | readonly PersonalTrainingPlanItemRecord[]
      | ((prev: readonly PersonalTrainingPlanItemRecord[]) => readonly PersonalTrainingPlanItemRecord[]),
  ) => {
    setLocalItemsByWeek((prev) => {
      const current = prev[planKey] ?? serverItemsForWeek;
      const next = typeof updater === "function" ? updater(current) : updater;
      return { ...prev, [planKey]: next };
    });
  };

  const sessionSaveCounts = useMemo(
    () => sessionSaveCountsByWeek[planKey] ?? {},
    [sessionSaveCountsByWeek, planKey],
  );
  const sessionEarnedXp = useMemo(
    () => sessionEarnedXpByWeek[planKey] ?? {},
    [sessionEarnedXpByWeek, planKey],
  );
  const sessionBonuses = useMemo(
    () => sessionBonusesByWeek[planKey] ?? {},
    [sessionBonusesByWeek, planKey],
  );

  // Compute completion, XP, and bonuses for any selected week client-side when accountResults is provided.
  const activeWeekStats = useMemo(() => {
    if (isOnInitialWeek && !accountResults) {
      return {
        completedIds: completedChallengeIds,
        drillXp: weeklyDrillXp,
        drillBonuses: weeklyDrillBonuses,
      };
    }

    if (!accountResults) {
      return {
        completedIds: matchedPastPlan?.completedChallengeIds ?? [],
        drillXp: {} as Readonly<Record<string, number>>,
        drillBonuses: {} as Readonly<Record<string, WeeklyDrillBonusSummary>>,
      };
    }

    if (items.length === 0) {
      return {
        completedIds: [] as readonly string[],
        drillXp: {} as Readonly<Record<string, number>>,
        drillBonuses: {} as Readonly<Record<string, WeeklyDrillBonusSummary>>,
      };
    }

    const { start, end } = getWeekRange(planYear, planWeekNumber);
    const startMs = start.getTime();
    const endMs = end.getTime();
    const itemIds = new Set(items.map((i) => i.challengeId));
    const weekResults = accountResults
      .filter((r) => {
        if (!itemIds.has(r.challengeId)) return false;
        const ms = (r.recordedAt instanceof Date ? r.recordedAt : new Date(r.recordedAt)).getTime();
        return ms >= startMs && ms < endMs;
      })
      .map((r) => ({
        challengeId: r.challengeId,
        metricValue: r.metricValue,
        recordedAt: r.recordedAt instanceof Date ? r.recordedAt : new Date(r.recordedAt),
      }));

    const targetsByChallenge = new Map<string, number | null>(
      items.map((i) => [i.challengeId, i.targetBenchmark ?? i.challenge?.defaultTargetGoal ?? null]),
    );
    const higherIsBetterByChallenge = new Map<string, boolean>(
      items.map((i) => [i.challengeId, i.challenge?.higherIsBetter ?? true]),
    );
    const pbMap = new Map<string, number>(Object.entries(personalBests));
    const summary = calculateWeeklyDrillXp({
      planResults: weekResults,
      targetsByChallenge,
      higherIsBetterByChallenge,
      personalBests: pbMap,
    });

    return {
      completedIds: Array.from(new Set(weekResults.map((r) => r.challengeId))),
      drillXp: summary.byChallenge,
      drillBonuses: summary.bonusesByChallenge,
    };
  }, [
    isOnInitialWeek,
    accountResults,
    completedChallengeIds,
    weeklyDrillXp,
    weeklyDrillBonuses,
    matchedPastPlan,
    items,
    planYear,
    planWeekNumber,
    personalBests,
  ]);

  const isViewingDifferentWeek = isOnInitialWeek
    ? isViewingPastPlan || planYear !== actualTodayYear || planWeekNumber !== actualTodayWeek
    : planYear !== actualTodayYear || planWeekNumber !== actualTodayWeek;

  useEffect(() => {
    if (!showXpBreakdown) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setShowXpBreakdown(false);
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [showXpBreakdown]);

  const categories = [
    { key: "all", label: "All Drills" },
    ...ALL_PICKER_CATEGORIES.filter((cat) =>
      availableChallenges.some((c) => c.skillCategory === cat.key),
    ),
  ];

  const previousPlanWithDrills = pastPlans
    .filter(
      (p) =>
        p.items.length > 0 &&
        (p.plan.year < planYear || (p.plan.year === planYear && p.plan.weekNumber < planWeekNumber)),
    )
    .sort((a, b) => b.plan.year - a.plan.year || b.plan.weekNumber - a.plan.weekNumber)[0] ?? null;

  if (!isSignedIn) {
    return (
      <section
        data-testid="personal-training-plan-card"
        className="bg-surface border-2 border-black rounded-2xl p-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
          <div className="flex items-center gap-2.5">
            <span className="w-7 h-7 rounded-lg bg-accent border-2 border-black flex items-center justify-center shrink-0">
              <ZapIcon className="w-4 h-4 text-black" />
            </span>
            <div>
              <span className="text-xs font-bold text-neutral-600 block">
                Week of {weekDateStr}
              </span>
              <h2 className="font-subtitle text-sm sm:text-base font-extrabold text-black leading-tight">
                Training Plan
              </h2>
            </div>
          </div>
        </div>

        <p className="text-xs sm:text-sm font-medium text-neutral-700 mb-4 leading-relaxed">
          Sign in to track your weekly training plan.
        </p>

        <div>
          <Link
            href="/player-login?returnTo=/training"
            className="inline-flex items-center justify-center text-center w-full min-h-11 py-2.5 px-4 rounded-xl bg-accent hover:bg-accent-hover text-black border-2 border-black text-sm font-bold shadow-[2px_2px_0px_0px_#000] active:translate-x-0.5 active:translate-y-0.5 transition-[transform,background-color,box-shadow] touch-manipulation select-none"
          >
            Sign In to Track Week →
          </Link>
        </div>
      </section>
    );
  }

  const completedSet = new Set([
    ...activeWeekStats.completedIds,
    ...Object.keys(sessionSaveCounts).filter((id) => (sessionSaveCounts[id] ?? 0) > 0),
  ]);
  const handleLocalResultSaved = (
    challengeId: string,
    metricValue: number,
    isPersonalBest: boolean,
    pointsEarned: number,
  ) => {
    setSessionSaveCountsByWeek((prev) => ({
      ...prev,
      [planKey]: {
        ...(prev[planKey] ?? {}),
        [challengeId]: ((prev[planKey] ?? {})[challengeId] ?? 0) + 1,
      },
    }));
    setSessionEarnedXpByWeek((prev) => ({
      ...prev,
      [planKey]: {
        ...(prev[planKey] ?? {}),
        [challengeId]: ((prev[planKey] ?? {})[challengeId] ?? 0) + pointsEarned,
      },
    }));
    const item = items.find((i) => i.challengeId === challengeId);
    const target = item?.targetBenchmark ?? item?.challenge?.defaultTargetGoal ?? null;
    const higherIsBetter = item?.challenge?.higherIsBetter ?? true;
    const hitTargetNow = didHitTarget(metricValue, target, higherIsBetter);
    if (hitTargetNow || isPersonalBest) {
      setSessionBonusesByWeek((prev) => {
        const weekMap = prev[planKey] ?? {};
        return {
          ...prev,
          [planKey]: {
            ...weekMap,
            [challengeId]: {
              hitTarget: (weekMap[challengeId]?.hitTarget ?? false) || hitTargetNow,
              hitPb: (weekMap[challengeId]?.hitPb ?? false) || isPersonalBest,
            },
          },
        };
      });
    }
  };
  const handleLocalResultUndone = (challengeId: string) => {
    setSessionSaveCountsByWeek((prev) => {
      const weekMap = prev[planKey] ?? {};
      return {
        ...prev,
        [planKey]: {
          ...weekMap,
          [challengeId]: Math.max(0, (weekMap[challengeId] ?? 0) - 1),
        },
      };
    });
  };

  const completedCount = items.filter((i) => completedSet.has(i.challengeId)).length;
  const progressPercent = items.length > 0 ? Math.round((completedCount / items.length) * 100) : 0;
  const totalWeekXp = items.reduce((sum, item) => {
    const serverXp = activeWeekStats.drillXp[item.challengeId] ?? 0;
    const localExtra = sessionEarnedXp[item.challengeId] ?? 0;
    return sum + serverXp + localExtra;
  }, 0);

  const planTitle = isViewingDifferentWeek
    ? activePlan?.plan.title && !isGeneratedPlanTitle(activePlan.plan.title)
      ? activePlan.plan.title
      : "Training Plan"
    : isGeneratedPlanTitle(activePlan?.plan.title)
    ? "Training Plan"
    : activePlan?.plan.title ?? "Training Plan";
  const focusNotes = activePlan?.plan.focusNotes ?? null;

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
        setItemsForCurrentWeek((prev) => [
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
        setItemsForCurrentWeek((prev) => prev.filter((i) => i.challengeId !== challengeId));
        router.refresh();
      } else {
        setPickerFeedback(res.error);
        setTimeout(() => setPickerFeedback(null), 3500);
      }
    });
  };

  const handleCopyLastWeek = () => {
    if (!previousPlanWithDrills) return;
    startAddTransition(async () => {
      setIsCopyingLastWeek(true);
      const res = await copyPreviousPersonalWeekAction({
        year: planYear,
        weekNumber: planWeekNumber,
      });
      setIsCopyingLastWeek(false);

      if (res.ok) {
        const copiedItems: PersonalTrainingPlanItemRecord[] = previousPlanWithDrills.items
          .slice(0, 6)
          .map((item, sortOrder) => ({
            ...item,
            id: `ptpi_local_${item.challengeId}`,
            planId: res.data.planId,
            sortOrder,
            challenge: item.challenge ?? challengeById.get(item.challengeId),
          }));
        setItemsForCurrentWeek(copiedItems);
        router.refresh();
      } else {
        setPickerFeedback(res.error);
        setTimeout(() => setPickerFeedback(null), 3500);
      }
    });
  };

  const openPickerForCategory = (categoryKey: string) => {
    setPickerCategory(categoryKey);
    setPickerSearchQuery("");
    setIsEditSheetOpen(true);
  };

  return (
    <section
      data-testid="personal-training-plan-card"
      className="bg-surface border-2 border-black rounded-2xl p-5 space-y-3"
    >
      {/* Header: 38px neon-lime target icon + two-line title/week stack + Edit button */}
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0">
          <span className="w-[38px] h-[38px] rounded-xl bg-accent border-2 border-black flex items-center justify-center shrink-0">
            <TargetIcon className="w-5 h-5 text-black" />
          </span>

          <div className="min-w-0">
            <h2 className="font-display text-2xl sm:text-[26px] font-black uppercase text-black leading-none tracking-tight truncate">
              {planTitle}
            </h2>

            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 mt-0.5 -ml-1">
              <div className="inline-flex items-center gap-0.5">
                <button
                  type="button"
                  onClick={() => selectWeek(prevYear, prevWeek)}
                  aria-label="Previous training week"
                  className="relative inline-flex h-5 w-5 items-center justify-center rounded-md text-neutral-600 hover:text-black hover:bg-black/5 active:bg-black/10 transition-colors cursor-pointer touch-manipulation before:absolute before:-inset-2 before:content-['']"
                >
                  <ChevronLeftIcon className="w-3.5 h-3.5" />
                </button>
                <span
                  data-testid="training-week-range"
                  className="text-xs font-bold text-neutral-600 tabular-nums leading-tight px-0.5"
                >
                  {weekRangeStr}
                </span>
                <button
                  type="button"
                  onClick={() => selectWeek(nextYear, nextWeek)}
                  aria-label="Next training week"
                  className="relative inline-flex h-5 w-5 items-center justify-center rounded-md text-neutral-600 hover:text-black hover:bg-black/5 active:bg-black/10 transition-colors cursor-pointer touch-manipulation before:absolute before:-inset-2 before:content-['']"
                >
                  <ChevronRightIcon className="w-3.5 h-3.5" />
                </button>
              </div>

              {isViewingDifferentWeek && (
                <button
                  type="button"
                  onClick={() => selectWeek(actualTodayYear, actualTodayWeek)}
                  className="text-xs font-bold text-neutral-600 hover:text-black underline underline-offset-2 transition-colors cursor-pointer touch-manipulation"
                >
                  Current Week →
                </button>
              )}
            </div>
          </div>
        </div>

        {availableChallenges.length > 0 && (
          <Button
            type="button"
            variant="secondary"
            size="sm"
            data-testid="expand-plan-picker-btn"
            aria-label="Edit week drills"
            onClick={() => setIsEditSheetOpen(true)}
            className="shrink-0"
          >
            Edit
          </Button>
        )}
      </div>

      {/* Duolingo-Style Chunky Progress Bar + Completion Count + Tappable XP Badge */}
      {items.length > 0 && (
        <div className="space-y-2">
          <div className="flex items-center gap-2.5 sm:gap-3">
            <div
              role="progressbar"
              aria-valuenow={completedCount}
              aria-valuemin={0}
              aria-valuemax={items.length}
              aria-label={`${completedCount} of ${items.length} drills practiced`}
              className="h-4 sm:h-[18px] flex-1 rounded-full bg-neutral-100 border-2 border-black overflow-hidden"
            >
              <div
                className="h-full rounded-full bg-accent transition-[width] duration-300"
                style={{ width: `${progressPercent}%` }}
              />
            </div>

            <span className="font-mono text-xs sm:text-sm font-black text-black tabular-nums shrink-0">
              {`${completedCount}/${items.length}`}
            </span>

            <button
              type="button"
              data-testid="weekly-xp-total"
              aria-expanded={showXpBreakdown}
              aria-label="Show XP breakdown"
              onClick={() => setShowXpBreakdown((prev) => !prev)}
              className={`relative inline-flex h-8 items-center gap-1.5 rounded-full border-2 border-black px-2.5 text-xs sm:text-sm font-black text-black tabular-nums cursor-pointer touch-manipulation select-none transition-colors shrink-0 before:absolute before:-inset-1.5 before:content-[''] ${
                showXpBreakdown
                  ? "bg-accent"
                  : "bg-white hover:bg-neutral-100"
              }`}
            >
              <ZapIcon className="w-3.5 h-3.5 fill-warning text-black shrink-0" />
              <span>{totalWeekXp > 0 ? `+${totalWeekXp} XP` : "0 XP"}</span>
              <InfoIcon className="w-3.5 h-3.5 text-neutral-600 shrink-0" />
            </button>
          </div>

          {showXpBreakdown && (
            <div
              role="region"
              aria-label="How XP works"
              data-testid="xp-breakdown-popover"
              className="rounded-xl border-2 border-black bg-neutral-100 p-3 space-y-2 text-xs disclosure-animate"
            >
              <p className="font-black uppercase tracking-wide text-black">How XP Works</p>
              <dl className="grid grid-cols-2 gap-x-4 gap-y-1.5 font-bold text-neutral-700 tabular-nums">
                <div className="flex items-center justify-between gap-2">
                  <dt>Log a drill</dt>
                  <dd className="font-black text-black shrink-0">+10 XP</dd>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <dt>Daily bonus</dt>
                  <dd className="font-black text-black shrink-0">+5 XP</dd>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <dt>Hit target</dt>
                  <dd className="font-black text-black shrink-0">+15 XP</dd>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <dt>New PB</dt>
                  <dd className="font-black text-black shrink-0">+25 XP</dd>
                </div>
              </dl>
            </div>
          )}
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
          <RellyMascot pose="confused" size="md" className="mx-auto" />
          <p className="text-sm font-bold text-black">No drills in this week yet</p>
          <p className="text-xs font-medium text-neutral-600 max-w-sm mx-auto">
            Pick up to 6 focus drills to practice this week.
          </p>
          {pickerFeedback && (
            <p role="status" className="text-xs font-bold text-black bg-warning border-2 border-black rounded-xl px-3 py-2 max-w-sm mx-auto">
              {pickerFeedback}
            </p>
          )}
          <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
            {availableChallenges.length > 0 && (
              <button
                type="button"
                onClick={() => openPickerForCategory("all")}
                className="inline-flex min-h-11 items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-accent hover:bg-accent-hover text-black border-2 border-black text-sm font-bold shadow-[2px_2px_0px_0px_#000] active:translate-x-0.5 active:translate-y-0.5 active:shadow-[1px_1px_0px_0px_#000] transition-[transform,background-color,box-shadow] cursor-pointer"
              >
                <PlusIcon className="w-4 h-4" />
                <span>Pick Focus Drills</span>
              </button>
            )}
            {previousPlanWithDrills && (
              <button
                type="button"
                data-testid="copy-last-week-btn"
                disabled={isCopyingLastWeek || isPending}
                onClick={handleCopyLastWeek}
                className="inline-flex min-h-11 items-center justify-center px-4 py-2 rounded-xl bg-white hover:bg-neutral-100 text-black border-2 border-black text-sm font-bold shadow-[2px_2px_0px_0px_#000] active:translate-x-0.5 active:translate-y-0.5 active:shadow-[1px_1px_0px_0px_#000] transition-[transform,background-color,box-shadow] cursor-pointer disabled:opacity-50"
              >
                {isCopyingLastWeek ? "Copying..." : "Copy Last Week"}
              </button>
            )}
          </div>
        </div>
      ) : (
        <DividedList as="ul">
          {items.map((item, idx) => {
            const isCompleted = completedSet.has(item.challengeId);
            const title = item.challenge?.title ?? "Drill";
            const effectiveTarget =
              item.targetBenchmark ?? item.challenge?.defaultTargetGoal ?? null;
            const targetText =
              item.customGoalDescription
                ? `Goal: ${item.customGoalDescription}`
                : effectiveTarget != null && item.challenge
                ? `Target: ${formatTargetDisplay({
                    trackingFormat: item.challenge.trackingFormat,
                    target: effectiveTarget,
                    scoreUnit: item.challenge.scoreUnit,
                  })}`
                : null;
            const earnedXp =
              (activeWeekStats.drillXp[item.challengeId] ?? 0) +
              (sessionEarnedXp[item.challengeId] ?? 0);
            const hitTarget =
              isCompleted &&
              ((activeWeekStats.drillBonuses[item.challengeId]?.hitTarget ?? false) ||
                (sessionBonuses[item.challengeId]?.hitTarget ?? false));
            const hitPb =
              isCompleted &&
              ((activeWeekStats.drillBonuses[item.challengeId]?.hitPb ?? false) ||
                (sessionBonuses[item.challengeId]?.hitPb ?? false));

            return (
              <DividedListRow key={item.id} as="li" className="py-0">
                <button
                  type="button"
                  onClick={() => setPreviewIndex(idx)}
                  aria-label={`Open ${title} to log an attempt`}
                  className="w-full text-left py-3.5 sm:py-4 px-2 -mx-2 rounded-xl hover:bg-black/[0.03] active:bg-black/[0.06] flex items-center gap-3 transition-colors cursor-pointer touch-manipulation"
                >
                  <span
                    aria-hidden="true"
                    className={`w-6 h-6 rounded-lg border-2 flex items-center justify-center shrink-0 ${
                      isCompleted
                        ? "bg-accent border-black text-black"
                        : "bg-white border-black text-transparent"
                    }`}
                  >
                    <CheckIcon className="w-3.5 h-3.5 stroke-[3]" />
                  </span>

                  <div className="min-w-0 flex-1">
                    <span className="font-bold text-sm sm:text-base text-black leading-snug block">
                      {title}
                      {hitTarget && (
                        <span
                          role="img"
                          aria-label="Target hit"
                          title="Target hit"
                          data-testid={`drill-target-hit-${item.challengeId}`}
                          className="inline-flex align-middle ml-1.5 -mt-0.5"
                        >
                          <BullseyeIcon className="h-[18px] w-[18px]" />
                        </span>
                      )}
                      {hitPb && (
                        <PickleballMedal
                          rank={1}
                          size={22}
                          className="inline-block align-middle ml-1.5 -mt-0.5"
                        />
                      )}
                    </span>
                    {targetText && (
                      <p className="text-xs sm:text-sm font-medium text-neutral-600 mt-0.5 truncate">
                        {targetText}
                      </p>
                    )}
                  </div>

                  {isCompleted ? (
                    <span
                      data-testid={`drill-xp-${item.challengeId}`}
                      className="inline-flex items-center gap-1 font-display text-base sm:text-lg font-black uppercase tracking-tight text-black tabular-nums leading-none shrink-0"
                    >
                      <ZapIcon className="w-3.5 h-3.5 fill-accent text-black shrink-0" />
                      <span>+{earnedXp > 0 ? earnedXp : 10} XP</span>
                    </span>
                  ) : (
                    <div
                      data-testid={`drill-xp-${item.challengeId}`}
                      className="flex flex-col items-end shrink-0 text-right"
                    >
                      <span className="inline-flex items-center gap-1 font-display text-base sm:text-lg font-black uppercase tracking-tight text-black tabular-nums leading-none">
                        <ZapIcon className="w-3.5 h-3.5 fill-warning text-black shrink-0" />
                        <span>+10 XP</span>
                      </span>
                      <span className="text-[11px] font-bold text-neutral-600 leading-tight mt-0.5">
                        +bonus
                      </span>
                    </div>
                  )}
                </button>
              </DividedListRow>
            );
          })}
        </DividedList>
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
          <div className="pr-12 min-w-0">
            <div className="flex items-center gap-2 min-w-0">
              <h2 className="font-display text-xl sm:text-2xl font-black text-black leading-tight truncate">
                Pick Focus Drills
              </h2>
              <span className="px-2.5 py-0.5 rounded-full border-2 border-black bg-white text-xs font-black text-black tabular-nums shrink-0">
                {items.length} / 6
              </span>
            </div>
            <p className="text-xs font-bold text-neutral-600 mt-0.5">
              Week of {weekDateStr}
            </p>
          </div>

          {pickerFeedback && (
            <p role="status" className="text-xs font-bold text-black bg-warning border-2 border-black rounded-xl px-3 py-2">
              {pickerFeedback}
            </p>
          )}

          {/* Search Input */}
          <SearchBar
            size="md"
            value={pickerSearchQuery}
            onChange={(e) => setPickerSearchQuery(e.target.value)}
            onClear={() => setPickerSearchQuery("")}
            clearAriaLabel="Clear drill search"
            placeholder="Search drills..."
            aria-label="Search drills"
            data-testid="picker-drill-search-input"
          />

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
                      ? "bg-black text-accent"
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
                  className="inline-flex min-h-10 items-center px-3.5 py-1.5 rounded-xl border-2 border-black bg-accent hover:bg-accent-hover text-black text-xs font-bold shadow-[2px_2px_0px_0px_#000] cursor-pointer"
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
                      inPlan ? "bg-accent/25" : "bg-white"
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
                          ? "bg-accent hover:bg-accent-hover text-black cursor-pointer"
                          : isLimitReached
                          ? "bg-neutral-100 text-neutral-500 border-neutral-300 cursor-not-allowed"
                          : "bg-white hover:bg-accent text-black cursor-pointer"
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
        year={planYear}
        weekNumber={planWeekNumber}
        onResultSaved={(challengeId, metricValue, isPersonalBest, details) =>
          handleLocalResultSaved(
            challengeId,
            metricValue,
            isPersonalBest,
            details?.pointsEarned ?? 10,
          )
        }
        onResultUndone={(challengeId) => handleLocalResultUndone(challengeId)}
      />
    </section>
  );
}
