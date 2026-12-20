import { toLocalDateTimeInput } from "@/lib/polls/defaults";
import type { NotificationDispatchSummary } from "@/lib/polls/types";
import type { WeatherQueryItem } from "./use-poll-weather";

export { toLocalDateTimeInput };

export function getBrowserTimeZone(): string | undefined {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || undefined;
  } catch {
    return undefined;
  }
}

export function buildWeatherQueryItems(
  entries: readonly {
    readonly key: string;
    readonly latitude: number | null;
    readonly longitude: number | null;
    readonly playAt: string | null | undefined;
  }[],
): WeatherQueryItem[] {
  const items: WeatherQueryItem[] = [];
  for (const entry of entries) {
    if (entry.latitude === null || entry.longitude === null || !entry.playAt) continue;
    const parsed = new Date(entry.playAt);
    if (Number.isNaN(parsed.getTime())) continue;
    items.push({
      key: entry.key,
      latitude: entry.latitude,
      longitude: entry.longitude,
      playAt: parsed.toISOString(),
    });
  }
  return items;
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
