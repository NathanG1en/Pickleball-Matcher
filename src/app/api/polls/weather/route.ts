import { NextResponse } from "next/server";
import { z } from "zod";
import { getActivePlayerAccountId } from "@/app/actions/action-context";
import {
  fetchHourlyWeatherForecast,
  type CourtWeatherForecast,
} from "@/lib/polls/weather";

const weatherRequestSchema = z.object({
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

export async function POST(request: Request) {
  const accountId = await getActivePlayerAccountId();
  if (!accountId) {
    return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const parsed = weatherRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid weather request." },
      { status: 400 },
    );
  }

  const entries = await Promise.all(
    parsed.data.requests.map(async (item) => {
      const forecast = await fetchHourlyWeatherForecast(
        item.latitude,
        item.longitude,
        item.playAt,
      );
      return [item.key, forecast] as const;
    }),
  );

  const forecasts: Record<string, CourtWeatherForecast | null> = {};
  for (const [key, forecast] of entries) {
    forecasts[key] = forecast;
  }

  return NextResponse.json({ forecasts });
}
