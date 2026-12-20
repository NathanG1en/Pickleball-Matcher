"use client";

import React, { useState, useMemo } from "react";
import Link from "next/link";
import {
  CalendarIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
} from "@/components/ui/icons";
import { calculateWeeklyStreak, formatMetricDisplay, getWeekNumberFromDate } from "@/lib/domain/training-calculator";
import { rankPersonalBests } from "@/lib/domain/training-history";
import { PickleballMedal } from "@/components/training/pickleball-medal";
import {
  getActivityIntensity,
  getActivityIntensityBarClass,
} from "@/components/ui/activity-calendar";
import type {
  TrainingResultRecord,
  ChallengeTemplateRecord,
  PersonalTrainingPlanRecord,
  PersonalTrainingPlanItemRecord,
} from "@/lib/domain/types";

import { InlineResultLogger, type RosterPlayerOption } from "@/components/training/inline-result-logger";
import { EditableAttemptRow } from "@/components/training/drill-history-client";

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
  readonly currentStreakWeeks?: number;
  readonly isSignedIn: boolean;
  readonly pastPlans?: readonly PastPlanSummary[];
  readonly rosterPlayers?: readonly RosterPlayerOption[];
  readonly currentAccountId?: string | null;
}

interface DayActivity {
  readonly dateStr: string; // YYYY-MM-DD
  readonly date: Date;
  readonly attempts: readonly {
    readonly result: TrainingResultRecord;
    readonly challenge?: ChallengeTemplateRecord;
    readonly isPersonalBest: boolean;
    readonly podiumRank?: 1 | 2 | 3;
    readonly scoreFormatted: string;
  }[];
}

const DAYS_OF_WEEK = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export function TrainingCalendar({
  trainingResults,
  challenges,
  personalBests = new Map(),
  currentStreakWeeks,
  isSignedIn,
  pastPlans = [],
  rosterPlayers = [],
  currentAccountId = null,
}: TrainingCalendarProps) {
  const streakWeeks = useMemo(
    () =>
      currentStreakWeeks !== undefined
        ? currentStreakWeeks
        : calculateWeeklyStreak(trainingResults.map((r) => new Date(r.recordedAt))),
    [currentStreakWeeks, trainingResults],
  );
  const challengeMap = useMemo(
    () => new Map(challenges.map((c) => [c.id, c])),
    [challenges],
  );

  const podiumRankByResultId = useMemo(() => {
    const byChallenge = new Map<string, TrainingResultRecord[]>();
    for (const r of trainingResults) {
      const list = byChallenge.get(r.challengeId);
      if (list) list.push(r);
      else byChallenge.set(r.challengeId, [r]);
    }
    const rankMap = new Map<string, 1 | 2 | 3>();
    for (const [challengeId, list] of byChallenge.entries()) {
      const challenge = challengeMap.get(challengeId);
      const ranked = rankPersonalBests(list, challenge?.higherIsBetter ?? true, 3);
      ranked.forEach((r, idx) => {
        rankMap.set(r.id, (idx + 1) as 1 | 2 | 3);
      });
    }
    return rankMap;
  }, [trainingResults, challengeMap]);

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
      const podiumRank = podiumRankByResultId.get(r.id);
      const isPersonalBest =
        podiumRank === 1 ||
        (pbMetric !== undefined && Math.abs(r.metricValue - pbMetric) < 0.001);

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
        podiumRank,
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
  }, [trainingResults, challengeMap, personalBests, podiumRankByResultId]);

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
  const [isLoggingForDate, setIsLoggingForDate] = useState(false);
  const [logChallengeId, setLogChallengeId] = useState<string>(() => challenges[0]?.id ?? "");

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

  const calendarWeeks = useMemo(() => {
    const weeks: (typeof calendarCells)[] = [];
    for (let i = 0; i < calendarCells.length; i += 7) {
      weeks.push(calendarCells.slice(i, i + 7));
    }
    return weeks;
  }, [calendarCells]);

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
        className="bg-[#FFFDF7] border-2 border-black rounded-2xl p-5 sm:p-6 space-y-4"
      >
        <div className="flex items-center gap-2.5 mb-3">
          <span className="w-8 h-8 rounded-xl bg-[#ccff00] border-2 border-black flex items-center justify-center shrink-0">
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

        <div>
          <Link
            href="/player-login?returnTo=/training"
            className="inline-flex items-center justify-center w-full min-h-[44px] py-3 px-4 rounded-xl bg-[#ccff00] hover:bg-[#b8eb00] text-black border-2 border-black text-sm font-bold shadow-[2px_2px_0px_0px_#000] active:translate-x-0.5 active:translate-y-0.5 transition-[transform,background-color,box-shadow,border-color,color,opacity] touch-manipulation select-none"
          >
            Sign In to View Training Calendar →
          </Link>
        </div>
      </section>
    );
  }

  return (
    <section
      data-testid="training-calendar-card"
      className="bg-[#FFFDF7] border-2 border-black rounded-2xl p-4 sm:p-5 space-y-4"
    >
      {/* Section Header + Month Stepper */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div className="flex items-center gap-2">
          <span className="w-6 h-6 rounded-md bg-[#ccff00] border-2 border-black flex items-center justify-center shrink-0">
            <CalendarIcon className="w-3.5 h-3.5 text-black" />
          </span>
          <h2 className="font-subtitle text-sm sm:text-base font-extrabold text-black leading-tight">
            Training Activity
          </h2>
        </div>

        {/* Compact Month Stepper Controls */}
        <div className="flex items-center gap-1.5 self-start sm:self-auto">
          <button
            type="button"
            onClick={goToToday}
            className="min-h-11 px-3 py-1 rounded-lg bg-white hover:bg-neutral-50 text-black border-2 border-black text-xs font-bold shadow-[1px_1px_0px_0px_#000] active:translate-x-0.5 active:translate-y-0.5 transition-[transform,background-color,box-shadow,border-color,color,opacity] touch-manipulation cursor-pointer"
          >
            Today
          </button>
          <div className="flex items-center bg-white border-2 border-black rounded-lg overflow-hidden">
            <button
              type="button"
              onClick={prevMonth}
              aria-label="Previous month"
              className="min-h-11 w-11 flex items-center justify-center hover:bg-neutral-50 border-r border-black/15 text-black transition-colors cursor-pointer"
            >
              <ChevronLeftIcon className="w-3.5 h-3.5" />
            </button>
            <span className="px-2.5 text-xs font-bold text-black min-w-[100px] text-center select-none">
              {monthName} {viewYear}
            </span>
            <button
              type="button"
              onClick={nextMonth}
              aria-label="Next month"
              className="min-h-11 w-11 flex items-center justify-center hover:bg-neutral-50 border-l border-black/15 text-black transition-colors cursor-pointer"
            >
              <ChevronRightIcon className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Compact 2x2 Stats Grid (4 cols on sm+) */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        <div className="bg-white border-2 border-black rounded-xl p-2.5 sm:p-3 text-center">
          <span className="font-display text-2xl sm:text-3xl font-black text-black leading-none block">
            {monthStats.activeDays}
          </span>
          <span className="text-[11px] font-medium text-neutral-500 mt-1 block">Active Days</span>
        </div>

        <div className="bg-white border-2 border-black rounded-xl p-2.5 sm:p-3 text-center">
          <span className="font-display text-2xl sm:text-3xl font-black text-black leading-none block">
            {monthStats.attemptsCount}
          </span>
          <span className="text-[11px] font-medium text-neutral-500 mt-1 block">Drills Logged</span>
        </div>

        <div className="bg-white border-2 border-black rounded-xl p-2.5 sm:p-3 text-center">
          <span className="font-display text-2xl sm:text-3xl font-black text-black leading-none block">
            {monthStats.pbCount}
          </span>
          <span className="text-[11px] font-medium text-neutral-500 mt-1 block">Personal Bests</span>
        </div>

        <div className="bg-white border-2 border-black rounded-xl p-2.5 sm:p-3 text-center">
          <span className="font-display text-2xl sm:text-3xl font-black text-black leading-none flex items-center justify-center gap-1">
            {streakWeeks} <span className="text-xs text-neutral-600 font-normal">{streakWeeks === 1 ? "week" : "weeks"}</span> {streakWeeks > 0 && <span aria-hidden="true" className="text-base">🔥</span>}
          </span>
          <span className="text-[11px] font-medium text-neutral-500 mt-1 block">Current Streak</span>
        </div>
      </div>

      {/* Calendar Grid */}
      <div className="space-y-1.5 sm:space-y-2.5">
        {/* Days of Week Header */}
        <div className="grid grid-cols-7 sm:gap-1.5 text-center pb-1">
          {DAYS_OF_WEEK.map((day) => (
            <span
              key={day}
              className="text-[10px] sm:text-[11px] font-bold uppercase text-neutral-600"
            >
              {day}
            </span>
          ))}
        </div>

        {/* Date Cells */}
        <div className="divide-y divide-black/10 border-t border-black/10 sm:divide-y-0 sm:border-t-0 sm:space-y-1.5">
          {calendarWeeks.map((week) => (
            <div key={week[0].dateStr} className="grid grid-cols-7 sm:gap-1.5">
              {week.map((cell) => {
                const hasActivity = Boolean(cell.activity && cell.activity.attempts.length > 0);
                const isSelected = selectedDateStr === cell.dateStr;
                const attemptCount = cell.activity?.attempts.length ?? 0;
                const hasPb = Boolean(cell.activity?.attempts.some((a) => a.isPersonalBest));
                const intensity = getActivityIntensity(attemptCount, hasActivity, [1, 3]);

                return (
                  <button
                    key={cell.dateStr}
                    type="button"
                    onClick={() => setSelectedDateStr(cell.dateStr)}
                    aria-label={`${cell.dateStr}: ${attemptCount} attempts`}
                    aria-pressed={isSelected}
                    className={`relative min-h-[48px] py-1.5 px-0.5 flex flex-col items-center justify-center gap-1 rounded-none bg-transparent border-0 active:bg-black/5 sm:active:bg-transparent sm:min-h-[54px] sm:p-1.5 sm:rounded-xl sm:justify-between sm:gap-0 transition-colors touch-manipulation cursor-pointer ${
                      isSelected
                        ? "sm:bg-[#ccff00] sm:text-black sm:font-black sm:border-2 sm:border-black sm:shadow-[2px_2px_0px_0px_#000]"
                        : cell.isToday
                        ? "sm:bg-white sm:text-black sm:border-2 sm:border-black sm:hover:bg-neutral-50"
                        : cell.isCurrentMonth
                        ? "sm:border sm:border-black/15 sm:bg-white sm:hover:bg-neutral-50 sm:text-black"
                        : "sm:border sm:border-transparent sm:bg-transparent sm:text-neutral-300"
                    }`}
                  >
                    {/* Date Number */}
                    <div className="flex items-center justify-center w-full relative">
                      <span
                        className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold leading-none sm:w-auto sm:h-auto sm:rounded-none sm:border-0 sm:bg-transparent sm:text-sm sm:leading-tight ${
                          isSelected
                            ? "bg-[#ccff00] border-2 border-black text-black font-black"
                            : cell.isToday
                            ? "border-2 border-black text-black font-black"
                            : cell.isCurrentMonth
                            ? "text-black"
                            : "text-neutral-300"
                        }`}
                      >
                        {cell.dayNumber}
                      </span>

                      {hasPb && (
                        <span
                          title="Personal Best achieved"
                          className="w-1.5 h-1.5 rounded-full bg-amber-500 absolute top-0.5 right-0.5 sm:top-0 sm:right-0 shrink-0"
                        />
                      )}
                    </div>

                    {/* Logged Practice Indicator */}
                    {hasActivity ? (
                      <>
                        <span
                          data-testid={`training-calendar-bar-${cell.dateStr}`}
                          data-intensity={intensity}
                          aria-hidden="true"
                          className={`sm:hidden inline-block w-5 h-1.5 rounded-full ${getActivityIntensityBarClass(intensity)}`}
                        />
                        <span
                          data-testid={`activity-bubble-${cell.dateStr}`}
                          className="hidden sm:inline-flex items-center justify-center min-w-[20px] h-[16px] px-1.5 rounded-full bg-black text-white text-[10px] font-black leading-none"
                        >
                          {attemptCount}
                        </span>
                      </>
                    ) : (
                      <>
                        <span className="sm:hidden h-1.5" />
                        <span className="hidden sm:block h-[16px]" />
                      </>
                    )}
                  </button>
                );
              })}
            </div>
          ))}
        </div>
      </div>

      {/* Selected Day Training Feed */}
      <div
        data-testid="calendar-day-inspector"
        className="pt-3 border-t border-black/10 space-y-3"
      >
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-display text-lg sm:text-xl font-black uppercase text-black leading-tight min-w-0">
              {selectedDateLabel}
            </h3>

            {selectedDateStr <= todayStr && challenges.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  if (!logChallengeId && challenges[0]) {
                    setLogChallengeId(challenges[0].id);
                  }
                  setIsLoggingForDate((prev) => !prev);
                }}
                className="shrink-0 min-h-[36px] px-4 py-1.5 rounded-full bg-[#ccff00] hover:bg-[#b8eb00] text-black border-2 border-black text-xs font-bold shadow-[2px_2px_0px_0px_#000] active:translate-x-[1px] active:translate-y-[1px] cursor-pointer touch-manipulation select-none"
              >
                {isLoggingForDate ? "Close Logger" : "+ Log Drill"}
              </button>
            )}
          </div>

          {selectedWeekPlan && (
            <div>
              <Link
                href={`/training?year=${selectedWeekPlan.plan.year}&week=${selectedWeekPlan.plan.weekNumber}`}
                className="text-xs font-bold text-black hover:underline inline-flex items-center gap-1"
              >
                <span className="underline underline-offset-2">
                  Training Week ({selectedWeekPlan.completedChallengeIds.length}/{selectedWeekPlan.items.length} drills)
                </span>
                <span>→</span>
              </Link>
            </div>
          )}
        </div>

        {isLoggingForDate && selectedDateStr <= todayStr && challenges.length > 0 && (
          <div className="p-3 rounded-xl bg-[#FFFDF7] border-2 border-black space-y-2.5">
            <div>
              <label htmlFor="calendar-log-drill-select" className="block text-xs font-bold text-neutral-600 mb-1">
                Select Drill for {selectedDateLabel}
              </label>
              <select
                id="calendar-log-drill-select"
                value={logChallengeId}
                onChange={(e) => setLogChallengeId(e.target.value)}
                className="w-full h-10 px-3 text-xs font-bold rounded-xl border-2 border-black bg-white focus:outline-none focus:ring-2 focus:ring-inset focus:ring-black/20"
              >
                {challenges.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.title}
                  </option>
                ))}
              </select>
            </div>
            {(() => {
              const selectedChallenge = challengeMap.get(logChallengeId) ?? challenges[0];
              if (!selectedChallenge) return null;
              return (
                <InlineResultLogger
                  key={`${selectedChallenge.id}-${selectedDateStr}`}
                  challenge={selectedChallenge}
                  rosterPlayers={rosterPlayers}
                  initialOpen={true}
                  initialDateStr={selectedDateStr}
                  hideToggleButton={true}
                  hideCloseButton={true}
                  onResultSaved={() => setIsLoggingForDate(false)}
                />
              );
            })()}
          </div>
        )}

        {selectedActivity && selectedActivity.attempts.length > 0 ? (
          <div className="space-y-2">
            {selectedActivity.attempts.map(({ result, challenge, isPersonalBest, podiumRank, scoreFormatted }) => {
              const timeStr = new Date(result.recordedAt).toLocaleTimeString("en-US", {
                hour: "numeric",
                minute: "2-digit",
              });

              const partners = (result.participants ?? [])
                .filter((p) => p.role === "partner" && p.playerName)
                .map((p) => p.playerName!);

              const canEdit = Boolean(
                challenge && (!currentAccountId || result.accountId === currentAccountId),
              );

              const medalRank = podiumRank ?? (isPersonalBest ? 1 : undefined);

              const summaryBody = (
                <div className="space-y-0.5 min-w-0">
                  <div className="flex items-center gap-1.5 flex-wrap">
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
                    {medalRank && <PickleballMedal rank={medalRank} size={22} />}
                  </div>
                  <p className="text-xs text-neutral-600">
                    <span className="font-bold text-black">{scoreFormatted}</span>
                    {" · "}
                    <span className="tabular-nums">{timeStr}</span>
                    {partners.length > 0 ? ` · with ${partners.join(", ")}` : ""}
                  </p>
                  {result.notes && (
                    <p className="text-xs text-neutral-500 italic">
                      &ldquo;{result.notes}&rdquo;
                    </p>
                  )}
                </div>
              );

              return (
                <div
                  key={result.id}
                  className="rounded-2xl bg-neutral-100/80 px-3.5 py-2.5"
                >
                  {canEdit && challenge ? (
                    <EditableAttemptRow
                      resultId={result.id}
                      challenge={challenge}
                      groupId={result.groupId ?? null}
                      initialScorePrimary={result.scorePrimary}
                      initialScoreSecondary={result.scoreSecondary}
                      initialNotes={result.notes}
                      initialRecordedAt={result.recordedAt}
                      attemptLabel={`${scoreFormatted} on ${selectedDateLabel}`}
                      canEdit={true}
                      isPartnerAttempt={Boolean(
                        currentAccountId &&
                          result.accountId !== currentAccountId &&
                          (result.participants ?? []).some(
                            (p) => p.accountId === currentAccountId && p.status === "accepted",
                          ),
                      )}
                    >
                      {summaryBody}
                    </EditableAttemptRow>
                  ) : (
                    summaryBody
                  )}
                </div>
              );
            })}
          </div>
        ) : (
          <p className="text-xs sm:text-sm font-medium text-neutral-600 py-3 text-center">
            No training drills logged on {selectedDateLabel}.
          </p>
        )}
      </div>
    </section>
  );
}
