"use client";

import React from "react";
import { useHydrated } from "@/lib/utils/hydration";

const TIME_FORMAT_OPTIONS: Intl.DateTimeFormatOptions = {
  hour: "numeric",
  minute: "2-digit",
};

const DATE_FORMAT_OPTIONS: Intl.DateTimeFormatOptions = {
  weekday: "short",
  month: "short",
  day: "numeric",
};

/**
 * Formats a date relative to `now` in local calendar days:
 * "Today", "Tomorrow", "In 2 days", "Yesterday", or short date fallback (e.g. "Fri, Dec 25").
 */
export function formatRelativePollDate(date: Date, now: Date = new Date()): string {
  const startOfDate = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const startOfNow = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const diffDays = Math.round(
    (startOfDate.getTime() - startOfNow.getTime()) / (24 * 60 * 60 * 1000),
  );

  if (diffDays === 0) return "Today";
  if (diffDays === 1) return "Tomorrow";
  if (diffDays === 2) return "In 2 days";
  if (diffDays === -1) return "Yesterday";
  return date.toLocaleDateString(undefined, DATE_FORMAT_OPTIONS);
}

export interface PollTimeDateProps {
  readonly date: Date | string | number;
  readonly format?: "time-first" | "date-comma-time";
  readonly className?: string;
  readonly timeClassName?: string;
  readonly dateClassName?: string;
}

/**
 * Renders a poll timestamp with either time-first (`6:30 PM (Tomorrow)`) or
 * natural inline (`Tomorrow, 6:30 PM`) formatting, SSR-safe via `useHydrated`.
 */
export function PollTimeDate({
  date,
  format = "time-first",
  className,
  timeClassName = "font-black text-black tabular-nums",
  dateClassName = "font-semibold text-neutral-500",
}: PollTimeDateProps) {
  const isHydrated = useHydrated();
  const d = typeof date === "string" || typeof date === "number" ? new Date(date) : date;
  const isValid = !Number.isNaN(d.getTime());
  const iso = isValid ? d.toISOString() : undefined;
  const timeStr = isHydrated && isValid ? d.toLocaleTimeString(undefined, TIME_FORMAT_OPTIONS) : "";
  const dateStr = isHydrated && isValid ? formatRelativePollDate(d) : "";

  if (format === "date-comma-time") {
    return (
      <time dateTime={iso} className={isHydrated ? className : `${className ?? ""} invisible`.trim()}>
        {dateStr && timeStr ? `${dateStr}, ${timeStr}` : timeStr}
      </time>
    );
  }

  return (
    <time dateTime={iso} className={isHydrated ? className : `${className ?? ""} invisible`.trim()}>
      <span className={timeClassName}>{timeStr}</span>
      {dateStr ? (
        <>
          {" "}
          <span className={dateClassName}>({dateStr})</span>
        </>
      ) : null}
    </time>
  );
}
