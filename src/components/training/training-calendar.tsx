"use client";

import React, { useState, useMemo } from "react";
import Link from "next/link";
import {
  CalendarIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  TrophyIcon,
} from "@/components/ui/icons";
import { formatMetricDisplay, getWeekNumberFromDate } from "@/lib/domain/training-calculator";
import type {
  TrainingResultRecord,
  ChallengeTemplateRecord,
  PersonalTrainingPlanRecord,
  PersonalTrainingPlanItemRecord,
  ChallengeSkillCategory,
} from "@/lib/domain/types";

export interface PastPlanSummary {
  readonly plan: PersonalTrainingPlanRecord;
  readonly items: readonly PersonalTrainingPlanItemRecord[];
  readonly completedChallengeIds: readonly string[];
}

export interface TrainingCalendarProps {
  readonly trainingResults: readonly TrainingResultRecord[];
  readonly challenges: readonly ChallengeTemplateRecord[];
  readonly personalBests?: ReadonlyMap<string, number>;
  readonly currentStreakDays?: number;
  readonly isSignedIn: boolean;
  readonly pastPlans?: readonly PastPlanSummary[];
}

const categoryLabels: Record<ChallengeSkillCategory, string> = {
  dinking: "Dinking",
  third_shot: "Third Shot",
  resets: "Resets",
  volleys: "Volleys",
  serving: "Serving",
  conditioning: "Conditioning",
  strategy: "Strategy",
};

interface DayActivity {
  readonly dateStr: string; // YYYY-MM-DD
  readonly date: Date;
  readonly attempts: readonly {
    readonly result: TrainingResultRecord;
    readonly challenge?: ChallengeTemplateRecord;
    readonly isPersonalBest: boolean;
    readonly scoreFormatted: string;
  }[];
}

const DAYS_OF_WEEK = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export function TrainingCalendar({
  trainingResults,
  challenges,
  personalBests = new Map(),
  currentStreakDays = 0,
  isSignedIn,
  pastPlans = [],
}: TrainingCalendarProps) {
  const challengeMap = useMemo(
    () => new Map(challenges.map((c) => [c.id, c])),
    [challenges],
  );

  // Group all results by local YYYY-MM-DD
  const activityByDate = useMemo(() => {
    const map = new Map<string, DayActivity>();

    for (const r of trainingResults) {
      const d = new Date(r.recordedAt);
      const year = d.getFullYear();
      const month = String(d.getMonth() + 1).padStart(2, "0");
      const day = String(d.getDate()).padStart(2, "0");
      const dateStr = `${year}-${month}-${day}`;

      const challenge = challengeMap.get(r.challengeId);
      const pbMetric = personalBests.get(r.challengeId);
      const isPersonalBest =
        pbMetric !== undefined &&
        Math.abs(r.metricValue - pbMetric) < 0.001;

      const scoreFormatted = challenge
        ? formatMetricDisplay({
            trackingFormat: challenge.trackingFormat,
            metricValue: r.metricValue,
            scoreUnit: challenge.scoreUnit,
            scorePrimary: r.scorePrimary,
            scoreSecondary: r.scoreSecondary,
          })
        : `${r.metricValue}`;

      const existing = map.get(dateStr);
      const entry = {
        result: r,
        challenge,
        isPersonalBest,
        scoreFormatted,
      };

      if (existing) {
        map.set(dateStr, {
          ...existing,
          attempts: [...existing.attempts, entry],
        });
      } else {
        map.set(dateStr, {
          dateStr,
          date: d,
          attempts: [entry],
        });
      }
    }

    return map;
  }, [trainingResults, challengeMap, personalBests]);

  const today = useMemo(() => new Date(), []);
  const todayStr = useMemo(() => {
    const y = today.getFullYear();
    const m = String(today.getMonth() + 1).padStart(2, "0");
    const d = String(today.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }, [today]);

  // Current viewed month & year
  const [viewDate, setViewDate] = useState(() => new Date(today.getFullYear(), today.getMonth(), 1));
  const [selectedDateStr, setSelectedDateStr] = useState<string>(todayStr);

  const viewYear = viewDate.getFullYear();
  const viewMonth = viewDate.getMonth(); // 0-indexed

  const monthName = viewDate.toLocaleDateString("en-US", { month: "long" });

  const prevMonth = () => {
    setViewDate(new Date(viewYear, viewMonth - 1, 1));
  };

  const nextMonth = () => {
    setViewDate(new Date(viewYear, viewMonth + 1, 1));
  };

  const goToToday = () => {
    setViewDate(new Date(today.getFullYear(), today.getMonth(), 1));
    setSelectedDateStr(todayStr);
  };

  // Calendar dates matrix for the viewMonth
  const calendarCells = useMemo(() => {
    const firstDayOfMonth = new Date(viewYear, viewMonth, 1).getDay(); // 0 is Sunday
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const daysInPrevMonth = new Date(viewYear, viewMonth, 0).getDate();

    const cells: {
      dateStr: string;
      dayNumber: number;
      isCurrentMonth: boolean;
      isToday: boolean;
      activity?: DayActivity;
    }[] = [];

    // Leading days from previous month
    for (let i = firstDayOfMonth - 1; i >= 0; i--) {
      const dayNum = daysInPrevMonth - i;
      const prevDate = new Date(viewYear, viewMonth - 1, dayNum);
      const y = prevDate.getFullYear();
      const m = String(prevDate.getMonth() + 1).padStart(2, "0");
      const d = String(dayNum).padStart(2, "0");
      const dateStr = `${y}-${m}-${d}`;
      cells.push({
        dateStr,
        dayNumber: dayNum,
        isCurrentMonth: false,
        isToday: dateStr === todayStr,
        activity: activityByDate.get(dateStr),
      });
    }

    // Days in current month
    for (let dayNum = 1; dayNum <= daysInMonth; dayNum++) {
      const m = String(viewMonth + 1).padStart(2, "0");
      const d = String(dayNum).padStart(2, "0");
      const dateStr = `${viewYear}-${m}-${d}`;
      cells.push({
        dateStr,
        dayNumber: dayNum,
        isCurrentMonth: true,
        isToday: dateStr === todayStr,
        activity: activityByDate.get(dateStr),
      });
    }

    // Trailing days to fill 35 or 42 grid cells
    const remaining = (7 - (cells.length % 7)) % 7;
    for (let dayNum = 1; dayNum <= remaining; dayNum++) {
      const nextDate = new Date(viewYear, viewMonth + 1, dayNum);
      const y = nextDate.getFullYear();
      const m = String(nextDate.getMonth() + 1).padStart(2, "0");
      const d = String(dayNum).padStart(2, "0");
      const dateStr = `${y}-${m}-${d}`;
      cells.push({
        dateStr,
        dayNumber: dayNum,
        isCurrentMonth: false,
        isToday: dateStr === todayStr,
        activity: activityByDate.get(dateStr),
      });
    }

    return cells;
  }, [viewYear, viewMonth, todayStr, activityByDate]);

  // Monthly stats (Strava-inspired)
  const monthStats = useMemo(() => {
    let activeDays = 0;
    let attemptsCount = 0;
    let pbCount = 0;

    for (const cell of calendarCells) {
      if (cell.isCurrentMonth && cell.activity && cell.activity.attempts.length > 0) {
        activeDays += 1;
        attemptsCount += cell.activity.attempts.length;
        pbCount += cell.activity.attempts.filter((a) => a.isPersonalBest).length;
      }
    }

    return {
      activeDays,
      attemptsCount,
      pbCount,
    };
  }, [calendarCells]);

  const selectedActivity = activityByDate.get(selectedDateStr);

  const selectedDateLabel = useMemo(() => {
    const parts = selectedDateStr.split("-").map(Number);
    if (parts.length === 3 && parts[0] && parts[1] && parts[2]) {
      const d = new Date(parts[0], parts[1] - 1, parts[2]);
      return d.toLocaleDateString("en-US", {
        weekday: "long",
        month: "short",
        day: "numeric",
        year: "numeric",
      });
    }
    return selectedDateStr;
  }, [selectedDateStr]);

  const selectedWeekPlan = useMemo(() => {
    const parts = selectedDateStr.split("-").map(Number);
    if (parts.length === 3 && parts[0] && parts[1] && parts[2]) {
      const d = new Date(parts[0], parts[1] - 1, parts[2]);
      const { year, weekNumber } = getWeekNumberFromDate(d);
      return pastPlans.find((p) => p.plan.year === year && p.plan.weekNumber === weekNumber) ?? null;
    }
    return null;
  }, [selectedDateStr, pastPlans]);

  if (!isSignedIn) {
    return (
      <section
        data-testid="training-calendar-card"
        className="bg-[#FFFDF7] border-[3px] border-black rounded-3xl p-5 sm:p-6 shadow-[4px_4px_0px_0px_#000]"
      >
        <div className="flex items-center gap-2.5 mb-3">
          <span className="w-8 h-8 rounded-xl bg-[#ccff00] border-2 border-black flex items-center justify-center shadow-[1.5px_1.5px_0px_0px_#000] shrink-0">
            <CalendarIcon className="w-4 h-4 text-black" />
          </span>
          <div>
            <h2 className="font-display text-lg sm:text-xl font-black uppercase text-black leading-tight">
              Training Activity Calendar
            </h2>
            <span className="text-xs font-bold text-neutral-600">
              Track consistency, streaks, and drill logs
            </span>
          </div>
        </div>

        <p className="text-xs sm:text-sm font-medium text-neutral-700 mb-4 leading-relaxed">
          Sign in to view your Strava-inspired training calendar, log daily practice consistency, celebrate personal bests, and inspect your full training history.
        </p>

        <Link
          href="/player-login?returnTo=/training"
          className="inline-flex items-center justify-center w-full min-h-[44px] py-3 px-4 rounded-xl bg-[#ccff00] hover:bg-[#b8eb00] text-black border-2 border-black text-sm font-bold shadow-[2px_2px_0px_0px_#000] active:translate-x-0.5 active:translate-y-0.5 transition-all touch-manipulation select-none"
        >
          Sign In to View Training Calendar →
        </Link>
      </section>
    );
  }

  return (
    <section
      data-testid="training-calendar-card"
      className="bg-[#FFFDF7] border-[3px] border-black rounded-3xl p-5 sm:p-6 lg:p-7 shadow-[4px_4px_0px_0px_#000] space-y-5"
    >
      {/* Calendar Header with Navigation */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b-2 border-black pb-4">
        <div className="flex items-center gap-2.5">
          <span className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-[#ccff00] border-2 border-black flex items-center justify-center shadow-[2px_2px_0px_0px_#000] shrink-0">
            <CalendarIcon className="w-5 h-5 text-black" />
          </span>
          <div>
            <h2 className="font-display text-lg sm:text-xl md:text-2xl font-black uppercase text-black leading-tight">
              Training Calendar
            </h2>
            <span className="text-xs font-bold text-neutral-600 block">
              Daily practice log & activity consistency
            </span>
          </div>
        </div>

        {/* Month Stepper Controls */}
        <div className="flex items-center gap-2 self-start sm:self-auto">
          <button
            type="button"
            onClick={goToToday}
            className="min-h-[40px] px-3 py-1.5 rounded-xl bg-white hover:bg-neutral-100 text-black border-2 border-black text-xs font-bold shadow-[1.5px_1.5px_0px_0px_#000] active:translate-x-0.5 active:translate-y-0.5 transition-all touch-manipulation"
          >
            Today
          </button>
          <div className="flex items-center bg-white border-2 border-black rounded-xl shadow-[1.5px_1.5px_0px_0px_#000] overflow-hidden">
            <button
              type="button"
              onClick={prevMonth}
              aria-label="Previous month"
              className="min-h-[40px] w-10 flex items-center justify-center hover:bg-neutral-100 border-r border-black/20 text-black transition-colors"
            >
              <ChevronLeftIcon className="w-4 h-4" />
            </button>
            <span className="px-3.5 text-xs sm:text-sm font-black uppercase text-black min-w-[120px] text-center select-none">
              {monthName} {viewYear}
            </span>
            <button
              type="button"
              onClick={nextMonth}
              aria-label="Next month"
              className="min-h-[40px] w-10 flex items-center justify-center hover:bg-neutral-100 border-l border-black/20 text-black transition-colors"
            >
              <ChevronRightIcon className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Strava Monthly Summary Highlights */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        <div className="bg-white border-2 border-black rounded-2xl p-3 shadow-[2px_2px_0px_0px_#000]">
          <span className="text-[11px] font-bold text-neutral-500 uppercase block">Active Days</span>
          <span className="font-display text-xl sm:text-2xl font-black text-black">
            {monthStats.activeDays} <span className="text-xs font-bold text-neutral-400">days</span>
          </span>
        </div>

        <div className="bg-white border-2 border-black rounded-2xl p-3 shadow-[2px_2px_0px_0px_#000]">
          <span className="text-[11px] font-bold text-neutral-500 uppercase block">Drills Logged</span>
          <span className="font-display text-xl sm:text-2xl font-black text-black">
            {monthStats.attemptsCount} <span className="text-xs font-bold text-neutral-400">attempts</span>
          </span>
        </div>

        <div className="bg-white border-2 border-black rounded-2xl p-3 shadow-[2px_2px_0px_0px_#000]">
          <span className="text-[11px] font-bold text-neutral-500 uppercase block">Personal Bests</span>
          <span className="font-display text-xl sm:text-2xl font-black text-black">
            {monthStats.pbCount} <span className="text-xs font-bold text-neutral-400">PBs</span>
          </span>
        </div>

        <div className="bg-white border-2 border-black rounded-2xl p-3 shadow-[2px_2px_0px_0px_#000]">
          <span className="text-[11px] font-bold text-neutral-500 uppercase block">Current Streak</span>
          <span className="font-display text-xl sm:text-2xl font-black text-black flex items-center gap-1">
            {currentStreakDays} <span className="text-xs font-bold text-neutral-400">days</span>
            {currentStreakDays > 0 && <span aria-hidden="true">🔥</span>}
          </span>
        </div>
      </div>

      {/* Calendar Grid Matrix */}
      <div className="bg-white border-2 border-black rounded-2xl p-3 sm:p-4 shadow-[3px_3px_0px_0px_#000] overflow-hidden">
        {/* Days of Week Header */}
        <div className="grid grid-cols-7 gap-1 text-center border-b border-black/10 pb-2 mb-1.5">
          {DAYS_OF_WEEK.map((day) => (
            <span
              key={day}
              className="text-[11px] sm:text-xs font-black uppercase text-neutral-500 tracking-wider"
            >
              {day}
            </span>
          ))}
        </div>

        {/* Date Cells */}
        <div className="grid grid-cols-7 gap-1 sm:gap-1.5">
          {calendarCells.map((cell) => {
            const hasActivity = Boolean(cell.activity && cell.activity.attempts.length > 0);
            const isSelected = selectedDateStr === cell.dateStr;
            const attemptCount = cell.activity?.attempts.length ?? 0;
            const hasPb = Boolean(cell.activity?.attempts.some((a) => a.isPersonalBest));

            return (
              <button
                key={cell.dateStr}
                type="button"
                onClick={() => setSelectedDateStr(cell.dateStr)}
                aria-label={`${cell.dateStr}: ${attemptCount} attempts`}
                aria-pressed={isSelected}
                className={`relative min-h-[50px] sm:min-h-[58px] p-1 sm:p-1.5 rounded-xl border flex flex-col justify-between transition-all touch-manipulation text-left ${
                  isSelected
                    ? "border-black ring-2 ring-black bg-[#f4ffaa]/50 z-10 shadow-[2px_2px_0px_0px_#000]"
                    : cell.isCurrentMonth
                    ? "border-black/15 bg-white hover:border-black hover:bg-neutral-50"
                    : "border-transparent bg-neutral-50/60 text-neutral-400"
                }`}
              >
                {/* Date Number & Today marker */}
                <div className="flex items-center justify-between w-full">
                  <span
                    className={`text-xs sm:text-sm font-bold ${
                      cell.isToday
                        ? "w-6 h-6 rounded-full bg-black text-white flex items-center justify-center font-black text-xs"
                        : cell.isCurrentMonth
                        ? "text-black"
                        : "text-neutral-400"
                    }`}
                  >
                    {cell.dayNumber}
                  </span>

                  {hasPb && (
                    <span
                      title="Personal Best achieved"
                      className="w-2.5 h-2.5 rounded-full bg-amber-400 border border-black shrink-0"
                    />
                  )}
                </div>

                {/* Strava Workout Indicator Bubble */}
                {hasActivity ? (
                  <div className="self-end mt-1">
                    <span
                      data-testid={`activity-bubble-${cell.dateStr}`}
                      className="inline-flex items-center justify-center min-w-[22px] h-[20px] px-1.5 rounded-full bg-[#ccff00] border border-black text-[11px] font-black text-black shadow-[1px_1px_0px_0px_#000]"
                    >
                      {attemptCount}
                    </span>
                  </div>
                ) : (
                  <div className="h-[20px]" />
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Selected Day Training Feed (Strava Inspector) */}
      <div
        data-testid="calendar-day-inspector"
        className="bg-white border-2 border-black rounded-2xl p-4 sm:p-5 shadow-[3px_3px_0px_0px_#000] space-y-3"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-black/10 pb-3">
          <div>
            <span className="text-[11px] font-bold uppercase text-neutral-500 block">
              Activity Details
            </span>
            <h3 className="font-display text-base sm:text-lg font-black uppercase text-black leading-tight">
              {selectedDateLabel}
            </h3>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {selectedWeekPlan && (
              <Link
                href={`/training?year=${selectedWeekPlan.plan.year}&week=${selectedWeekPlan.plan.weekNumber}`}
                className="text-xs font-bold text-neutral-700 hover:text-black underline flex items-center gap-1"
              >
                <span>Week Plan ({selectedWeekPlan.completedChallengeIds.length}/{selectedWeekPlan.items.length} drills) →</span>
              </Link>
            )}
            {selectedActivity && selectedActivity.attempts.length > 0 && (
              <span className="text-xs font-black uppercase px-2.5 py-1 rounded-full bg-[#ccff00] border-2 border-black text-black shadow-[1px_1px_0px_0px_#000]">
                {selectedActivity.attempts.length} {selectedActivity.attempts.length === 1 ? "attempt" : "attempts"} logged
              </span>
            )}
          </div>
        </div>

        {selectedActivity && selectedActivity.attempts.length > 0 ? (
          <div className="space-y-2.5">
            {selectedActivity.attempts.map(({ result, challenge, isPersonalBest, scoreFormatted }) => {
              const categoryLabel = challenge?.skillCategory
                ? categoryLabels[challenge.skillCategory] ?? challenge.skillCategory
                : "Drill";

              const timeStr = new Date(result.recordedAt).toLocaleTimeString("en-US", {
                hour: "numeric",
                minute: "2-digit",
              });

              return (
                <div
                  key={result.id}
                  className="p-3 sm:p-3.5 rounded-xl border-2 border-black bg-[#FFFDF7] shadow-[2px_2px_0px_0px_#000] flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                >
                  <div className="space-y-1 min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-[10px] font-black uppercase px-1.5 py-0.5 rounded bg-neutral-100 border border-black/20 text-black">
                        {categoryLabel}
                      </span>
                      {challenge ? (
                        <Link
                          href={`/training/drills/${challenge.id}`}
                          className="text-sm font-bold text-black hover:underline truncate"
                        >
                          {challenge.title}
                        </Link>
                      ) : (
                        <span className="text-sm font-bold text-black">Practice Drill</span>
                      )}
                      {isPersonalBest && (
                        <span className="inline-flex items-center gap-1 text-[10px] font-black uppercase px-1.5 py-0.5 rounded bg-amber-300 border border-black text-black">
                          <TrophyIcon className="w-3 h-3" /> PB
                        </span>
                      )}
                    </div>

                    {result.notes && (
                      <p className="text-xs text-neutral-600 italic">
                        &ldquo;{result.notes}&rdquo;
                      </p>
                    )}
                  </div>

                  <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0 pt-1 sm:pt-0 border-t sm:border-t-0 border-black/10">
                    <span className="text-xs font-bold text-neutral-500 tabular-nums">
                      {timeStr}
                    </span>
                    <span className="font-display text-base sm:text-lg font-black text-black tabular-nums bg-white px-2.5 py-1 rounded-lg border border-black">
                      {scoreFormatted}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="text-center py-6 px-4 space-y-2 bg-neutral-50 rounded-xl border border-dashed border-black/20">
            <p className="text-xs sm:text-sm font-medium text-neutral-600">
              No training drills logged on {selectedDateLabel}.
            </p>
            {selectedDateStr === todayStr && (
              <p className="text-xs font-bold text-neutral-800">
                Ready to practice? Choose a drill from your weekly plan or the library below!
              </p>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
