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

export interface PollTimeDateProps {
  readonly date: Date | string | number;
  readonly className?: string;
  readonly timeClassName?: string;
  readonly dateClassName?: string;
}

/**
 * Renders a poll timestamp with the time prominent first and the date secondary
 * in parentheses (e.g. `6:30 PM (Sat, Dec 19)`), SSR-safe via `useHydrated`.
 */
export function PollTimeDate({
  date,
  className,
  timeClassName = "font-black text-black tabular-nums",
  dateClassName = "font-semibold text-neutral-500",
}: PollTimeDateProps) {
  const isHydrated = useHydrated();
  const d = typeof date === "string" || typeof date === "number" ? new Date(date) : date;
  const isValid = !Number.isNaN(d.getTime());
  const iso = isValid ? d.toISOString() : undefined;
  const timeStr = isHydrated && isValid ? d.toLocaleTimeString(undefined, TIME_FORMAT_OPTIONS) : "";
  const dateStr = isHydrated && isValid ? d.toLocaleDateString(undefined, DATE_FORMAT_OPTIONS) : "";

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
