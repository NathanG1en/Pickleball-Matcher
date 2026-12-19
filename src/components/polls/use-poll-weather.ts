"use client";

import { useEffect, useMemo, useState } from "react";
import type { CourtWeatherForecast } from "@/lib/polls/weather";

export interface WeatherQueryItem {
  readonly key: string;
  readonly latitude: number;
  readonly longitude: number;
  readonly playAt: string;
}

/**
 * Batch-fetches hourly weather forecasts for all court options that have coordinates
 * and a valid play timestamp. Returns a map of key -> CourtWeatherForecast | null.
 */
export function usePollWeather(
  items: readonly WeatherQueryItem[],
): Record<string, CourtWeatherForecast | null> {
  const [forecasts, setForecasts] = useState<Record<string, CourtWeatherForecast | null>>({});

  const signature = useMemo(
    () =>
      items
        .map(
          (item) =>
            `${item.key}|${item.latitude.toFixed(3)}|${item.longitude.toFixed(3)}|${item.playAt}`,
        )
        .join(";;"),
    [items],
  );

  useEffect(() => {
    if (!signature || items.length === 0) {
      return;
    }

    const controller = new AbortController();
    const payload = {
      requests: items.slice(0, 12).map((item) => ({
        key: item.key,
        latitude: item.latitude,
        longitude: item.longitude,
        playAt: item.playAt,
      })),
    };

    fetch("/api/polls/weather", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      signal: controller.signal,
    })
      .then(async (res) => {
        if (!res.ok) return null;
        return (await res.json()) as {
          forecasts?: Record<string, CourtWeatherForecast | null>;
        };
      })
      .then((data) => {
        if (!data?.forecasts || controller.signal.aborted) return;
        setForecasts((prev) => ({ ...prev, ...data.forecasts }));
      })
      .catch(() => {
        // Ignore network/abort errors — weather pill simply stays hidden
      });

    return () => {
      controller.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signature]);

  return forecasts;
}
