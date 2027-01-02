export interface CalendarMonth {
  readonly year: number;
  /** 0 to 11, as in `Date`. */
  readonly month: number;
}

export interface CalendarDay {
  /** Local `YYYY-MM-DD`. */
  readonly value: string;
  readonly day: number;
}

/** The month holding a `YYYY-MM-DD` value. */
export function monthOf(value: string): CalendarMonth {
  const [year, month] = value.split("-").map(Number);
  return { year: year!, month: month! - 1 };
}

export function addMonths({ year, month }: CalendarMonth, count: number): CalendarMonth {
  const total = year * 12 + month + count;
  return { year: Math.floor(total / 12), month: ((total % 12) + 12) % 12 };
}

/** The month as Sunday-first weeks of seven, with null for days outside it. */
export function calendarWeeks({ year, month }: CalendarMonth): (CalendarDay | null)[][] {
  const leading = new Date(year, month, 1).getDay();
  const dayCount = new Date(year, month + 1, 0).getDate();
  const cells: (CalendarDay | null)[] = Array.from({ length: leading }, () => null);
  for (let day = 1; day <= dayCount; day += 1) {
    cells.push({
      day,
      value: `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`,
    });
  }
  while (cells.length % 7 !== 0) cells.push(null);
  return Array.from({ length: cells.length / 7 }, (_, week) => cells.slice(week * 7, week * 7 + 7));
}
