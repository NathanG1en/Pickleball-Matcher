import { toLocalDateTimeInput } from "@/lib/polls/defaults";
import { formatNotificationSummary } from "@relly/core/polls/format";
import type { WeatherQueryItem } from "./use-poll-weather";

export { formatNotificationSummary, toLocalDateTimeInput };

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
