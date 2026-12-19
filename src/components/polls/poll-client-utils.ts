import type { NotificationDispatchSummary } from "@/lib/polls/types";

export function getBrowserTimeZone(): string | undefined {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || undefined;
  } catch {
    return undefined;
  }
}

export function toLocalDateTimeInput(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function formatNotificationSummary(summary: NotificationDispatchSummary | null): string {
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
