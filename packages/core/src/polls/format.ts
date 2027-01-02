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
  const diffDays = Math.round((startOfDate.getTime() - startOfNow.getTime()) / (24 * 60 * 60 * 1000));

  if (diffDays === 0) return "Today";
  if (diffDays === 1) return "Tomorrow";
  if (diffDays === 2) return "In 2 days";
  if (diffDays === -1) return "Yesterday";
  return date.toLocaleDateString(undefined, DATE_FORMAT_OPTIONS);
}

/** How many alerts a publish or confirm sent, as the end of a feedback sentence. */
export function formatNotificationSummary(
  summary: {
    readonly pushConfigured: boolean;
    readonly targetedSubscriptions: number;
    readonly sentCount: number;
    readonly alreadySentCount: number;
    readonly failedCount: number;
    readonly expiredPrunedCount: number;
  } | null,
): string {
  if (!summary) return "";
  if (!summary.pushConfigured) {
    return " Push alerts are not configured on this server yet, so share the poll link in your group chat.";
  }
  if (summary.targetedSubscriptions === 0) {
    return " No opted-in devices yet — use Share to post it in your group chat.";
  }
  const parts: string[] = [];
  if (summary.sentCount > 0) parts.push(`${summary.sentCount} alert${summary.sentCount === 1 ? "" : "s"} sent`);
  if (summary.alreadySentCount > 0) parts.push(`${summary.alreadySentCount} already delivered`);
  if (summary.failedCount > 0) parts.push(`${summary.failedCount} failed`);
  if (summary.expiredPrunedCount > 0) parts.push(`${summary.expiredPrunedCount} expired removed`);
  return parts.length > 0 ? ` (${parts.join(", ")}).` : ".";
}
