import { z } from "zod";
import { fetchHourlyWeatherForecast, type CourtWeatherForecast } from "@/lib/polls/weather";

/** Forecasts for several courts at once, for the web and mobile polls. */
export const weatherRequestSchema = z.object({
  requests: z
    .array(
      z.object({
        key: z.string().trim().min(1).max(120),
        latitude: z.number().finite().min(-90).max(90),
        longitude: z.number().finite().min(-180).max(180),
        playAt: z.string().datetime({ offset: true }),
      }),
    )
    .max(12),
});

export type WeatherRequests = z.output<typeof weatherRequestSchema>["requests"];

export async function forecastCourts(requests: WeatherRequests): Promise<Record<string, CourtWeatherForecast | null>> {
  const entries = await Promise.all(
    requests.map(async (item) =>
      [item.key, await fetchHourlyWeatherForecast(item.latitude, item.longitude, item.playAt)] as const,
    ),
  );
  return Object.fromEntries(entries);
}
