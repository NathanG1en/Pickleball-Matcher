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
