"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowUpRightIcon, CalendarIcon, FlameIcon } from "@/components/ui/icons";
import {
  calculateWeeklyStreak,
  formatMetricDisplay,
  getWeekNumberFromDate,
} from "@/lib/domain/training-calculator";
import { rankPersonalBests } from "@/lib/domain/training-history";
import { formatCalendarDateLabel } from "@/components/ui/activity-calendar";
import type {
  ChallengeTemplateRecord,
  TrainingResultRecord,
} from "@/lib/domain/types";
import type { RosterPlayerOption } from "@/components/training/inline-result-logger";
import {
  TrainingCalendarDayInspector,
  type DayActivity,
  type PastPlanSummary,
} from "@/components/training/training-calendar-day-inspector";
import { TrainingCalendarModal } from "@/components/training/training-calendar-modal";

export type { PastPlanSummary };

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

const WEEKDAY_LETTERS = ["S", "M", "T", "W", "T", "F", "S"] as const;

function toDateStr(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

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
      const dateStr = toDateStr(d);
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
  const todayStr = useMemo(() => toDateStr(today), [today]);

  // 7-day strip for the current Sunday–Saturday week
  const currentWeekDays = useMemo(() => {
    const sunday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - today.getDay());
    return Array.from({ length: 7 }, (_, i) => {
      const date = new Date(sunday.getFullYear(), sunday.getMonth(), sunday.getDate() + i);
      const dateStr = toDateStr(date);
      return {
        date,
        dateStr,
        dayNumber: date.getDate(),
        letter: WEEKDAY_LETTERS[i],
        isToday: dateStr === todayStr,
        activity: activityByDate.get(dateStr),
      };
    });
  }, [today, todayStr, activityByDate]);

  const [selectedDateStr, setSelectedDateStr] = useState<string>(todayStr);
  const [isFullCalendarOpen, setIsFullCalendarOpen] = useState(false);

  const selectedActivity = activityByDate.get(selectedDateStr);
  const selectedDateLabel = useMemo(
    () => formatCalendarDateLabel(selectedDateStr),
    [selectedDateStr],
  );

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
        className="bg-surface border-2 border-black rounded-2xl p-5 sm:p-6 space-y-4"
      >
        <div className="flex items-center gap-2.5 mb-3">
          <span className="w-8 h-8 rounded-xl bg-accent border-2 border-black flex items-center justify-center shrink-0">
            <CalendarIcon className="w-4 h-4 text-black" />
          </span>
          <div>
            <h2 className="font-subtitle text-sm sm:text-base font-extrabold text-black leading-tight">
              Training Activity Calendar
            </h2>
            <span className="text-xs font-bold text-neutral-600">
              Track consistency, streaks, and drill logs
            </span>
          </div>
        </div>

        <p className="text-xs sm:text-sm font-medium text-neutral-700 mb-4 leading-relaxed">
          Sign in to view your calendar and drill history.
        </p>

        <div>
          <Link
            href="/player-login?returnTo=/training"
            className="inline-flex items-center justify-center w-full min-h-[44px] py-3 px-4 rounded-xl bg-accent hover:bg-accent-hover text-black border-2 border-black text-sm font-bold shadow-[2px_2px_0px_0px_#000] active:translate-x-0.5 active:translate-y-0.5 transition-[transform,background-color,box-shadow,border-color,color,opacity] touch-manipulation select-none"
          >
            Sign In to View Training Calendar →
          </Link>
        </div>
      </section>
    );
  }

  const inspectorSharedProps = {
    selectedDateStr,
    selectedDateLabel,
    todayStr,
    selectedActivity,
    selectedWeekPlan,
    challenges,
    challengeMap,
    rosterPlayers,
    currentAccountId,
  };

  return (
    <>
      <section
        data-testid="training-calendar-card"
        className="bg-surface border-2 border-black rounded-2xl p-4 sm:p-5 space-y-4"
      >
        {/* Header: Icon + THIS WEEK on left, Calendar pop-out button on right */}
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-8 h-8 rounded-xl bg-accent border-2 border-black flex items-center justify-center shrink-0">
              <CalendarIcon className="w-4 h-4 text-black" />
            </span>
            <h2 className="font-display text-xl sm:text-2xl font-black uppercase text-black leading-none truncate">
              This Week
            </h2>
          </div>

          <button
            type="button"
            data-testid="open-full-calendar-btn"
            onClick={() => setIsFullCalendarOpen(true)}
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border-2 border-black bg-white hover:bg-neutral-100 px-3 py-1.5 text-xs sm:text-sm font-bold text-black shadow-[2px_2px_0px_0px_#000] active:translate-x-0.5 active:translate-y-0.5 active:shadow-[1px_1px_0px_0px_#000] transition-[transform,background-color,box-shadow] cursor-pointer touch-manipulation select-none shrink-0"
          >
            <span>Calendar</span>
            <ArrowUpRightIcon className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Zoomed-in 7-Day Weekly Strip */}
        <div className="grid grid-cols-7 gap-1 text-center" data-testid="weekly-calendar-strip">
          {currentWeekDays.map((day) => {
            const hasActivity = Boolean(day.activity && day.activity.attempts.length > 0);
            const attemptCount = day.activity?.attempts.length ?? 0;
            const isSelected = selectedDateStr === day.dateStr;

            return (
              <button
                key={day.dateStr}
                type="button"
                onClick={() => setSelectedDateStr(day.dateStr)}
                aria-label={`${day.dateStr}: ${attemptCount} attempts`}
                aria-pressed={isSelected}
                className="flex flex-col items-center gap-1.5 py-1 rounded-xl hover:bg-black/5 transition-colors cursor-pointer touch-manipulation"
              >
                <span
                  className={`text-xs uppercase ${
                    isSelected || day.isToday
                      ? "font-black text-black"
                      : "font-bold text-neutral-500"
                  }`}
                >
                  {day.letter}
                </span>

                <span
                  className={`flex h-9 w-9 sm:h-10 sm:w-10 items-center justify-center rounded-full text-sm font-extrabold tabular-nums transition-colors ${
                    isSelected
                      ? "bg-accent border-2 border-black text-black"
                      : day.isToday
                      ? "bg-white border-2 border-black text-black"
                      : "text-black"
                  }`}
                >
                  {day.dayNumber}
                </span>

                <span className="h-4 flex items-center justify-center">
                  {hasActivity && (
                    <FlameIcon
                      data-testid={`week-day-flame-${day.dateStr}`}
                      className="w-4 h-4 text-orange-500"
                    />
                  )}
                </span>
              </button>
            );
          })}
        </div>

        {/* Selected Day Feed */}
        <TrainingCalendarDayInspector
          {...inspectorSharedProps}
          selectId="calendar-log-drill-select"
        />
      </section>

      <TrainingCalendarModal
        isOpen={isFullCalendarOpen}
        onClose={() => setIsFullCalendarOpen(false)}
        today={today}
        todayStr={todayStr}
        selectedDateStr={selectedDateStr}
        onSelectDate={setSelectedDateStr}
        activityByDate={activityByDate}
        streakWeeks={streakWeeks}
        dayInspector={
          <TrainingCalendarDayInspector
            {...inspectorSharedProps}
            selectId="full-calendar-log-drill-select"
            testId="full-calendar-day-inspector"
          />
        }
      />
    </>
  );
}
