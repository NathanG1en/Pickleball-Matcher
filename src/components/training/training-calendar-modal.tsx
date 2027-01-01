"use client";

import React, { useMemo, useState } from "react";
import { BottomSheet } from "@/components/ui/bottom-sheet";
import { CalendarIcon, FlameIcon } from "@/components/ui/icons";
import {
  CalendarDayNumber,
  CalendarMonthStepper,
  CalendarWeekdayHeader,
  buildCalendarMonthCells,
  chunkCalendarWeeks,
  getActivityIntensity,
  getActivityIntensityBarClass,
  getCalendarDayButtonClassName,
} from "@/components/ui/activity-calendar";
import type { DayActivity } from "@/components/training/training-calendar-day-inspector";

interface TrainingCalendarModalProps {
  readonly isOpen: boolean;
  readonly onClose: () => void;
  readonly today: Date;
  readonly todayStr: string;
  readonly selectedDateStr: string;
  readonly onSelectDate: (dateStr: string) => void;
  readonly activityByDate: ReadonlyMap<string, DayActivity>;
  readonly streakWeeks: number;
  readonly dayInspector: React.ReactNode;
}

export function TrainingCalendarModal({
  isOpen,
  onClose,
  today,
  todayStr,
  selectedDateStr,
  onSelectDate,
  activityByDate,
  streakWeeks,
  dayInspector,
}: TrainingCalendarModalProps) {
  const [viewDate, setViewDate] = useState(
    () => new Date(today.getFullYear(), today.getMonth(), 1),
  );

  const viewYear = viewDate.getFullYear();
  const viewMonth = viewDate.getMonth();
  const monthName = viewDate.toLocaleDateString("en-US", { month: "long" });

  const calendarCells = useMemo(
    () =>
      buildCalendarMonthCells(viewYear, viewMonth, todayStr).map((cell) => ({
        ...cell,
        activity: activityByDate.get(cell.dateStr),
      })),
    [viewYear, viewMonth, todayStr, activityByDate],
  );

  const calendarWeeks = useMemo(() => chunkCalendarWeeks(calendarCells), [calendarCells]);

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

    return { activeDays, attemptsCount, pbCount };
  }, [calendarCells]);

  return (
    <BottomSheet
      isOpen={isOpen}
      onClose={onClose}
      desktopVariant="center"
      ariaLabel="Full Training Calendar"
      dataTestId="full-training-calendar-modal"
    >
      <div className="space-y-4">
        {/* Header + Month Stepper */}
        <div className="pr-12 space-y-2.5">
          <div className="flex items-center gap-2">
            <span className="w-7 h-7 rounded-lg bg-accent border-2 border-black flex items-center justify-center shrink-0">
              <CalendarIcon className="w-4 h-4 text-black" />
            </span>
            <h2 className="font-display text-xl sm:text-2xl font-black uppercase text-black leading-none">
              Training Calendar
            </h2>
          </div>

          <CalendarMonthStepper
            monthName={monthName}
            viewYear={viewYear}
            onToday={() => {
              setViewDate(new Date(today.getFullYear(), today.getMonth(), 1));
              onSelectDate(todayStr);
            }}
            onPrevMonth={() => setViewDate(new Date(viewYear, viewMonth - 1, 1))}
            onNextMonth={() => setViewDate(new Date(viewYear, viewMonth + 1, 1))}
            todayClassName="min-h-11 px-3 py-1"
            wrapperClassName="flex items-center gap-1.5"
          />
        </div>

        {/* Monthly Stats */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          <div className="bg-white border-2 border-black rounded-xl p-2.5 text-center">
            <span className="font-display text-2xl font-black text-black leading-none block">
              {monthStats.activeDays}
            </span>
            <span className="text-[11px] font-medium text-neutral-500 mt-1 block">Active Days</span>
          </div>

          <div className="bg-white border-2 border-black rounded-xl p-2.5 text-center">
            <span className="font-display text-2xl font-black text-black leading-none block">
              {monthStats.attemptsCount}
            </span>
            <span className="text-[11px] font-medium text-neutral-500 mt-1 block">Drills Logged</span>
          </div>

          <div className="bg-white border-2 border-black rounded-xl p-2.5 text-center">
            <span className="font-display text-2xl font-black text-black leading-none block">
              {monthStats.pbCount}
            </span>
            <span className="text-[11px] font-medium text-neutral-500 mt-1 block">Personal Bests</span>
          </div>

          <div className="bg-white border-2 border-black rounded-xl p-2.5 text-center">
            <span className="font-display text-2xl font-black text-black leading-none flex items-center justify-center gap-1">
              <span>{streakWeeks}</span>
              <span className="text-xs text-neutral-600 font-normal">
                {streakWeeks === 1 ? "week" : "weeks"}
              </span>
              {streakWeeks > 0 && <FlameIcon className="w-4 h-4 text-orange-500 shrink-0" />}
            </span>
            <span className="text-[11px] font-medium text-neutral-500 mt-1 block">Current Streak</span>
          </div>
        </div>

        {/* Full Month Grid */}
        <div className="space-y-1.5 sm:space-y-2">
          <CalendarWeekdayHeader />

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
                      onClick={() => onSelectDate(cell.dateStr)}
                      aria-label={`${cell.dateStr}: ${attemptCount} attempts`}
                      aria-pressed={isSelected}
                      className={getCalendarDayButtonClassName({
                        isSelected,
                        isToday: cell.isToday,
                        isCurrentMonth: cell.isCurrentMonth,
                      })}
                    >
                      <div className="flex items-center justify-center w-full relative">
                        <CalendarDayNumber
                          dayNumber={cell.dayNumber}
                          isSelected={isSelected}
                          isToday={cell.isToday}
                          isCurrentMonth={cell.isCurrentMonth}
                        />
                        {hasPb && (
                          <span
                            title="Personal Best achieved"
                            className="w-1.5 h-1.5 rounded-full bg-amber-500 absolute top-0.5 right-0.5 sm:top-0 sm:right-0 shrink-0"
                          />
                        )}
                      </div>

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

        {/* Selected Day Feed inside full calendar */}
        {dayInspector}
      </div>
    </BottomSheet>
  );
}
