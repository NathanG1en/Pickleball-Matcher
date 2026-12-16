"use client";

import React, { useMemo, useState } from "react";
import { ChevronLeftIcon, ChevronRightIcon } from "@/components/ui/icons";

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
    <div
      role="tablist"
      aria-label={ariaLabel}
      data-testid="activity-view-tabs"
      className="flex items-center gap-1 p-1 bg-neutral-100 rounded-xl border-2 border-black w-fit shrink-0"
    >
      <button
        type="button"
        role="tab"
        aria-selected={viewMode === "list"}
        data-testid="activity-view-tab-list"
        onClick={() => onChange("list")}
        className={`px-3 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
          viewMode === "list"
            ? "bg-black text-white shadow-[1px_1px_0px_0px_#000]"
            : "text-neutral-700 hover:text-black hover:bg-neutral-200"
        }`}
      >
        List
      </button>
      <button
        type="button"
        role="tab"
        aria-selected={viewMode === "calendar"}
        data-testid="activity-view-tab-calendar"
        onClick={() => onChange("calendar")}
        className={`px-3 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
          viewMode === "calendar"
            ? "bg-black text-white shadow-[1px_1px_0px_0px_#000]"
            : "text-neutral-700 hover:text-black hover:bg-neutral-200"
        }`}
      >
        Calendar
      </button>
    </div>
  );
}

export interface ActivityCalendarProps<T> {
  readonly items: readonly T[];
  readonly getItemDate: (item: T) => Date | string;
  readonly renderDayItems: (items: readonly T[], selectedDateLabel: string) => React.ReactNode;
  readonly emptyDayMessage?: (selectedDateLabel: string) => string;
  readonly dataTestId?: string;
}

export function ActivityCalendar<T>({
  items,
  getItemDate,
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

  const calendarCells = useMemo(() => {
    const firstDayOfMonth = new Date(viewYear, viewMonth, 1).getDay();
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const daysInPrevMonth = new Date(viewYear, viewMonth, 0).getDate();

    const cells: {
      dateStr: string;
      dayNumber: number;
      isCurrentMonth: boolean;
      isToday: boolean;
      dayItems: readonly T[];
    }[] = [];

    for (let i = firstDayOfMonth - 1; i >= 0; i--) {
      const dayNum = daysInPrevMonth - i;
      const prevDate = new Date(viewYear, viewMonth - 1, dayNum);
      const dateStr = toLocalDateKey(prevDate);
      cells.push({
        dateStr,
        dayNumber: dayNum,
        isCurrentMonth: false,
        isToday: dateStr === todayStr,
        dayItems: itemsByDate.get(dateStr) ?? [],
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
        dayItems: itemsByDate.get(dateStr) ?? [],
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
        dayItems: itemsByDate.get(dateStr) ?? [],
      });
    }

    return cells;
  }, [viewYear, viewMonth, todayStr, itemsByDate]);

  const selectedItems = itemsByDate.get(selectedDateStr) ?? [];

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

  return (
    <div data-testid={dataTestId} className="space-y-3.5">
      {/* Month Stepper */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-3 text-xs font-bold text-neutral-600">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-full bg-[#ccff00] border-2 border-black inline-block" />
            Selected
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-full bg-white border-2 border-black inline-block" />
            Today
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={goToToday}
            className="min-h-[34px] px-2.5 py-1 rounded-lg bg-white hover:bg-neutral-50 text-black border-2 border-black text-xs font-bold shadow-[1px_1px_0px_0px_#000] active:translate-x-0.5 active:translate-y-0.5 transition-all touch-manipulation cursor-pointer"
          >
            Today
          </button>
          <div className="flex items-center bg-white border-2 border-black rounded-lg shadow-[1px_1px_0px_0px_#000] overflow-hidden">
            <button
              type="button"
              onClick={prevMonth}
              aria-label="Previous month"
              className="min-h-[34px] w-8 flex items-center justify-center hover:bg-neutral-50 border-r border-black/15 text-black transition-colors cursor-pointer"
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
              className="min-h-[34px] w-8 flex items-center justify-center hover:bg-neutral-50 border-l border-black/15 text-black transition-colors cursor-pointer"
            >
              <ChevronRightIcon className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Calendar Grid */}
      <div className="bg-white border-2 border-black rounded-2xl p-3 sm:p-4 space-y-2.5 overflow-hidden">
        <div className="grid grid-cols-7 gap-1 sm:gap-1.5 text-center pb-1">
          {DAYS_OF_WEEK.map((day) => (
            <span
              key={day}
              className="text-[10px] sm:text-[11px] font-bold uppercase text-neutral-400"
            >
              {day}
            </span>
          ))}
        </div>

        <div className="grid grid-cols-7 gap-1 sm:gap-1.5">
          {calendarCells.map((cell) => {
            const count = cell.dayItems.length;
            const hasActivity = count > 0;
            const isSelected = selectedDateStr === cell.dateStr;

            return (
              <button
                key={cell.dateStr}
                type="button"
                onClick={() => setSelectedDateStr(cell.dateStr)}
                aria-label={`${cell.dateStr}: ${count} ${count === 1 ? "session" : "sessions"}`}
                aria-pressed={isSelected}
                className={`relative min-h-[44px] sm:min-h-[52px] p-1 sm:p-1.5 rounded-xl flex flex-col items-center justify-between transition-colors touch-manipulation cursor-pointer ${
                  isSelected
                    ? "bg-[#ccff00] text-black font-black border-2 border-black shadow-[2px_2px_0px_0px_#000]"
                    : cell.isToday
                      ? "bg-white text-black border-2 border-black hover:bg-neutral-50"
                      : cell.isCurrentMonth
                        ? "border border-black/15 bg-white hover:bg-neutral-50 text-black"
                        : "border border-transparent bg-transparent text-neutral-300"
                }`}
              >
                <span
                  className={`text-xs sm:text-sm font-bold leading-tight ${
                    isSelected || cell.isToday || cell.isCurrentMonth
                      ? "text-black"
                      : "text-neutral-300"
                  }`}
                >
                  {cell.dayNumber}
                </span>

                {hasActivity ? (
                  <span
                    data-testid={`activity-calendar-bubble-${cell.dateStr}`}
                    className="inline-flex items-center justify-center min-w-[20px] h-[16px] px-1.5 rounded-full bg-black text-white text-[10px] font-black leading-none"
                  >
                    {count}
                  </span>
                ) : (
                  <span className="h-[16px]" />
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Selected Day Inspector */}
      <div
        data-testid="activity-calendar-day-inspector"
        className="bg-white border-2 border-black rounded-2xl p-3.5 sm:p-4 space-y-2.5"
      >
        <h3 className="font-display text-base sm:text-lg font-black uppercase text-black leading-tight border-b border-black/10 pb-2">
          {selectedDateLabel}
        </h3>

        {selectedItems.length > 0 ? (
          renderDayItems(selectedItems, selectedDateLabel)
        ) : (
          <p className="text-xs sm:text-sm font-medium text-neutral-600 py-3 text-center bg-neutral-50/70 rounded-xl border border-dashed border-black/15">
            {emptyDayMessage(selectedDateLabel)}
          </p>
        )}
      </div>
    </div>
  );
}
