"use client";

import React, { useMemo, useState } from "react";
import { ChevronLeftIcon, ChevronRightIcon } from "@/components/ui/icons";
import { SegmentedTabs } from "@/components/ui/segmented-tabs";

const DAYS_OF_WEEK = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;

export function toLocalDateKey(dateInput: Date | string): string {
  const d = dateInput instanceof Date ? dateInput : new Date(dateInput);
  if (Number.isNaN(d.getTime())) return "";
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export interface ActivityViewTabsProps {
  readonly viewMode: "list" | "calendar";
  readonly onChange: (mode: "list" | "calendar") => void;
  readonly ariaLabel?: string;
}

export function ActivityViewTabs({
  viewMode,
  onChange,
  ariaLabel = "Activity view",
}: ActivityViewTabsProps) {
  return (
    <SegmentedTabs
      ariaLabel={ariaLabel}
      dataTestId="activity-view-tabs"
      size="sm"
      fullWidth={false}
      className="w-fit shrink-0"
      value={viewMode}
      onChange={(next) => onChange(next)}
      items={[
        { value: "list", label: "List", testId: "activity-view-tab-list" },
        { value: "calendar", label: "Calendar", testId: "activity-view-tab-calendar" },
      ]}
    />
  );
}

export type ActivityIntensity = "none" | "low" | "medium" | "high";

export function getActivityIntensity(
  volume: number,
  hasActivity: boolean,
  thresholds: readonly [number, number] = [3, 6],
): ActivityIntensity {
  if (!hasActivity) return "none";
  if (volume <= thresholds[0]) return "low";
  if (volume <= thresholds[1]) return "medium";
  return "high";
}

export function buildCalendarMonthCells(
  viewYear: number,
  viewMonth: number,
  todayStr: string,
): Array<{
  dateStr: string;
  dayNumber: number;
  isCurrentMonth: boolean;
  isToday: boolean;
}> {
  const firstDayOfMonth = new Date(viewYear, viewMonth, 1).getDay();
  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
  const daysInPrevMonth = new Date(viewYear, viewMonth, 0).getDate();

  const cells: Array<{
    dateStr: string;
    dayNumber: number;
    isCurrentMonth: boolean;
    isToday: boolean;
  }> = [];

  for (let i = firstDayOfMonth - 1; i >= 0; i--) {
    const dayNum = daysInPrevMonth - i;
    const prevDate = new Date(viewYear, viewMonth - 1, dayNum);
    const dateStr = toLocalDateKey(prevDate);
    cells.push({
      dateStr,
      dayNumber: dayNum,
      isCurrentMonth: false,
      isToday: dateStr === todayStr,
    });
  }

  for (let dayNum = 1; dayNum <= daysInMonth; dayNum++) {
    const m = String(viewMonth + 1).padStart(2, "0");
    const d = String(dayNum).padStart(2, "0");
    const dateStr = `${viewYear}-${m}-${d}`;
    cells.push({
      dateStr,
      dayNumber: dayNum,
      isCurrentMonth: true,
      isToday: dateStr === todayStr,
    });
  }

  const remaining = (7 - (cells.length % 7)) % 7;
  for (let dayNum = 1; dayNum <= remaining; dayNum++) {
    const nextDate = new Date(viewYear, viewMonth + 1, dayNum);
    const dateStr = toLocalDateKey(nextDate);
    cells.push({
      dateStr,
      dayNumber: dayNum,
      isCurrentMonth: false,
      isToday: dateStr === todayStr,
    });
  }

  return cells;
}

export function chunkCalendarWeeks<T>(cells: readonly T[]): T[][] {
  const weeks: T[][] = [];
  for (let i = 0; i < cells.length; i += 7) {
    weeks.push(cells.slice(i, i + 7));
  }
  return weeks;
}

export function formatCalendarDateLabel(dateStr: string): string {
  const parts = dateStr.split("-").map(Number);
  if (parts.length === 3 && parts[0] && parts[1] && parts[2]) {
    const d = new Date(parts[0], parts[1] - 1, parts[2]);
    return d.toLocaleDateString("en-US", {
      weekday: "long",
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  }
  return dateStr;
}

export function formatShortCalendarDateLabel(dateStr: string): string {
  const parts = dateStr.split("-").map(Number);
  if (parts.length === 3 && parts[0] && parts[1] && parts[2]) {
    const d = new Date(parts[0], parts[1] - 1, parts[2]);
    return d.toLocaleDateString("en-US", {
      weekday: "short",
      month: "short",
      day: "numeric",
    });
  }
  return dateStr;
}

export function getCalendarDayButtonClassName({
  isSelected,
  isToday,
  isCurrentMonth,
}: {
  readonly isSelected: boolean;
  readonly isToday: boolean;
  readonly isCurrentMonth: boolean;
}): string {
  const stateClasses = isSelected
    ? "sm:bg-accent sm:text-black sm:font-black sm:border-2 sm:border-black sm:shadow-[2px_2px_0px_0px_#000]"
    : isToday
      ? "sm:bg-white sm:text-black sm:border-2 sm:border-black sm:hover:bg-neutral-50"
      : isCurrentMonth
        ? "sm:border sm:border-black/15 sm:bg-white sm:hover:bg-neutral-50 sm:text-black"
        : "sm:border sm:border-transparent sm:bg-transparent sm:text-neutral-500";
  return `relative min-h-[48px] py-1.5 px-0.5 flex flex-col items-center justify-center gap-1 rounded-none bg-transparent border-0 active:bg-black/5 sm:active:bg-transparent sm:min-h-[52px] sm:p-1.5 sm:rounded-xl sm:justify-between sm:gap-0 transition-colors touch-manipulation cursor-pointer ${stateClasses}`;
}

export function CalendarWeekdayHeader() {
  return (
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
  );
}

export function CalendarMonthStepper({
  monthName,
  viewYear,
  onToday,
  onPrevMonth,
  onNextMonth,
  todayClassName = "min-h-[34px] px-2.5 py-1",
  wrapperClassName = "flex items-center justify-end gap-1.5",
}: {
  readonly monthName: string;
  readonly viewYear: number;
  readonly onToday: () => void;
  readonly onPrevMonth: () => void;
  readonly onNextMonth: () => void;
  readonly todayClassName?: string;
  readonly wrapperClassName?: string;
}) {
  return (
    <div className={wrapperClassName}>
      <button
        type="button"
        onClick={onToday}
        className={`${todayClassName} rounded-lg bg-white hover:bg-neutral-50 text-black border-2 border-black text-xs font-bold shadow-[1px_1px_0px_0px_#000] active:translate-x-0.5 active:translate-y-0.5 transition-[transform,background-color,box-shadow,border-color,color,opacity] touch-manipulation cursor-pointer`}
      >
        Today
      </button>
      <div className="flex items-center bg-white border-2 border-black rounded-lg overflow-hidden">
        <button
          type="button"
          onClick={onPrevMonth}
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
          onClick={onNextMonth}
          aria-label="Next month"
          className="min-h-11 w-11 flex items-center justify-center hover:bg-neutral-50 border-l border-black/15 text-black transition-colors cursor-pointer"
        >
          <ChevronRightIcon className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}

export function CalendarDayNumber({
  dayNumber,
  isSelected,
  isToday,
  isCurrentMonth,
}: {
  readonly dayNumber: number;
  readonly isSelected: boolean;
  readonly isToday: boolean;
  readonly isCurrentMonth: boolean;
}) {
  return (
    <span
      className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold leading-none sm:w-auto sm:h-auto sm:rounded-none sm:border-0 sm:bg-transparent sm:text-sm sm:leading-tight ${
        isSelected
          ? "bg-accent border-2 border-black text-black font-black"
          : isToday
          ? "border-2 border-black text-black font-black"
          : isCurrentMonth
          ? "text-black"
          : "text-neutral-500"
      }`}
    >
      {dayNumber}
    </span>
  );
}

export function getActivityIntensityBarClass(intensity: ActivityIntensity): string {
  switch (intensity) {
    case "low":
      return "bg-accent border border-black/75";
    case "medium":
      return "bg-lime-600";
    case "high":
      return "bg-black";
    default:
      return "";
  }
}

export interface ActivityCalendarProps<T> {
  readonly items: readonly T[];
  readonly getItemDate: (item: T) => Date | string;
  readonly getItemCount?: (item: T) => number;
  readonly intensityThresholds?: readonly [number, number];
  readonly renderDayItems: (items: readonly T[], selectedDateLabel: string) => React.ReactNode;
  readonly emptyDayMessage?: (selectedDateLabel: string) => string;
  readonly dataTestId?: string;
}

export function ActivityCalendar<T>({
  items,
  getItemDate,
  getItemCount,
  intensityThresholds = [3, 6],
  renderDayItems,
  emptyDayMessage = (dateLabel) => `No sessions on ${dateLabel}.`,
  dataTestId = "activity-calendar",
}: ActivityCalendarProps<T>) {
  const today = useMemo(() => new Date(), []);
  const todayStr = useMemo(() => toLocalDateKey(today), [today]);

  const itemsByDate = useMemo(() => {
    const map = new Map<string, T[]>();
    for (const item of items) {
      const key = toLocalDateKey(getItemDate(item));
      if (!key) continue;
      const list = map.get(key);
      if (list) list.push(item);
      else map.set(key, [item]);
    }
    return map;
  }, [items, getItemDate]);

  // Default to the most recent session's date so the user immediately sees activity on the grid
  const initialFocusDate = useMemo(() => {
    let latestTime = -Infinity;
    let latestDate: Date | null = null;
    for (const item of items) {
      const raw = getItemDate(item);
      const d = raw instanceof Date ? raw : new Date(raw);
      const t = d.getTime();
      if (!Number.isNaN(t) && t > latestTime) {
        latestTime = t;
        latestDate = d;
      }
    }
    return latestDate ?? today;
  }, [items, getItemDate, today]);

  const [viewDate, setViewDate] = useState(
    () => new Date(initialFocusDate.getFullYear(), initialFocusDate.getMonth(), 1),
  );
  const [selectedDateStr, setSelectedDateStr] = useState<string>(() =>
    toLocalDateKey(initialFocusDate),
  );

  const viewYear = viewDate.getFullYear();
  const viewMonth = viewDate.getMonth();
  const monthName = viewDate.toLocaleDateString("en-US", { month: "long" });

  const prevMonth = () => setViewDate(new Date(viewYear, viewMonth - 1, 1));
  const nextMonth = () => setViewDate(new Date(viewYear, viewMonth + 1, 1));
  const goToToday = () => {
    setViewDate(new Date(today.getFullYear(), today.getMonth(), 1));
    setSelectedDateStr(todayStr);
  };

  const calendarCells = useMemo(
    () =>
      buildCalendarMonthCells(viewYear, viewMonth, todayStr).map((cell) => ({
        ...cell,
        dayItems: itemsByDate.get(cell.dateStr) ?? [],
      })),
    [viewYear, viewMonth, todayStr, itemsByDate],
  );

  const calendarWeeks = useMemo(() => chunkCalendarWeeks(calendarCells), [calendarCells]);

  const selectedItems = itemsByDate.get(selectedDateStr) ?? [];

  const selectedDateLabel = useMemo(
    () => formatCalendarDateLabel(selectedDateStr),
    [selectedDateStr],
  );

  return (
    <div data-testid={dataTestId} className="space-y-4">
      {/* Month Stepper */}
      <CalendarMonthStepper
        monthName={monthName}
        viewYear={viewYear}
        onToday={goToToday}
        onPrevMonth={prevMonth}
        onNextMonth={nextMonth}
      />

      {/* Calendar Grid */}
      <div className="space-y-1.5 sm:space-y-2.5">
        <CalendarWeekdayHeader />

        <div className="divide-y divide-black/10 border-t border-black/10 sm:divide-y-0 sm:border-t-0 sm:space-y-1.5">
          {calendarWeeks.map((week) => (
            <div key={week[0].dateStr} className="grid grid-cols-7 sm:gap-1.5">
              {week.map((cell) => {
                const count = cell.dayItems.length;
                const hasActivity = count > 0;
                const isSelected = selectedDateStr === cell.dateStr;
                const gameCount = getItemCount
                  ? cell.dayItems.reduce((sum, item) => sum + Math.max(0, getItemCount(item)), 0)
                  : count;
                const intensity = getActivityIntensity(gameCount, hasActivity, intensityThresholds);

                return (
                  <button
                    key={cell.dateStr}
                    type="button"
                    onClick={() => setSelectedDateStr(cell.dateStr)}
                    aria-label={`${cell.dateStr}: ${count} ${count === 1 ? "session" : "sessions"}${getItemCount && gameCount > 0 ? `, ${gameCount} ${gameCount === 1 ? "game" : "games"}` : ""}`}
                    aria-pressed={isSelected}
                    className={getCalendarDayButtonClassName({
                      isSelected,
                      isToday: cell.isToday,
                      isCurrentMonth: cell.isCurrentMonth,
                    })}
                  >
                    <CalendarDayNumber
                      dayNumber={cell.dayNumber}
                      isSelected={isSelected}
                      isToday={cell.isToday}
                      isCurrentMonth={cell.isCurrentMonth}
                    />

                    {hasActivity ? (
                      <>
                        <span
                          data-testid={`activity-calendar-bar-${cell.dateStr}`}
                          data-intensity={intensity}
                          aria-hidden="true"
                          className={`sm:hidden inline-block w-5 h-1.5 rounded-full ${getActivityIntensityBarClass(intensity)}`}
                        />
                        <span
                          data-testid={`activity-calendar-bubble-${cell.dateStr}`}
                          className="hidden sm:inline-flex items-center justify-center min-w-[20px] h-[16px] px-1.5 rounded-full bg-black text-white text-[10px] font-black leading-none"
                        >
                          {count}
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

      {/* Selected Day Inspector */}
      <div
        data-testid="activity-calendar-day-inspector"
        className="pt-3 border-t border-black/10 space-y-2.5"
      >
        <h3 className="font-display text-base sm:text-lg font-black uppercase text-black leading-tight">
          {selectedDateLabel}
        </h3>

        {selectedItems.length > 0 ? (
          renderDayItems(selectedItems, selectedDateLabel)
        ) : (
          <p className="text-xs sm:text-sm font-medium text-neutral-600 py-3 text-center">
            {emptyDayMessage(selectedDateLabel)}
          </p>
        )}
      </div>
    </div>
  );
}
