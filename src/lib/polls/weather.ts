export type WeatherCondition =
  | "clear"
  | "partly_cloudy"
  | "cloudy"
  | "fog"
  | "rain"
  | "snow"
  | "storm";

export interface CourtWeatherForecast {
  readonly tempF: number;
  readonly precipProbability: number;
  readonly windMph: number;
  readonly weatherCode: number;
  readonly condition: WeatherCondition;
  readonly isAdverse: boolean;
}

const FORECAST_CACHE_TTL_MS = 15 * 60 * 1000;
const MAX_CACHE_ENTRIES = 250;
const MAX_FORECAST_HORIZON_MS = 16 * 24 * 60 * 60 * 1000;
const MAX_PAST_WINDOW_MS = 6 * 60 * 60 * 1000;

interface CacheEntry {
  readonly value: CourtWeatherForecast | null;
  readonly expiresAt: number;
}

const weatherCache = new Map<string, CacheEntry>();

export function classifyWeatherCode(code: number): WeatherCondition {
  if (code === 0 || code === 1) return "clear";
  if (code === 2) return "partly_cloudy";
  if (code === 3) return "cloudy";
  if (code === 45 || code === 48) return "fog";
  if (
    (code >= 51 && code <= 67) ||
    (code >= 80 && code <= 82)
  ) {
    return "rain";
  }
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) {
    return "snow";
  }
  if (code >= 95 && code <= 99) {
    return "storm";
  }
  return "partly_cloudy";
}

export function isAdverseWeather(params: {
  precipProbability: number;
  windMph: number;
  condition: WeatherCondition;
}): boolean {
  return (
    params.precipProbability >= 35 ||
    params.windMph >= 15 ||
    params.condition === "rain" ||
    params.condition === "storm" ||
    params.condition === "snow"
  );
}

/**
 * Formats a Date into Open-Meteo's UTC hourly key (`YYYY-MM-DDTHH:00`),
 * rounding to the nearest hour.
 */
export function toNearestUtcHourKey(date: Date): string {
  const roundedMs = Math.round(date.getTime() / (60 * 60 * 1000)) * 60 * 60 * 1000;
  const rounded = new Date(roundedMs);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${rounded.getUTCFullYear()}-${pad(rounded.getUTCMonth() + 1)}-${pad(rounded.getUTCDate())}T${pad(rounded.getUTCHours())}:00`;
}

export function parseOpenMeteoHourlyForecast(
  payload: unknown,
  targetHourKey: string,
): CourtWeatherForecast | null {
  if (!payload || typeof payload !== "object") return null;
  const hourly = (payload as { hourly?: Record<string, unknown> }).hourly;
  if (!hourly || typeof hourly !== "object") return null;

  const times = Array.isArray(hourly.time) ? hourly.time : null;
  const temps = Array.isArray(hourly.temperature_2m) ? hourly.temperature_2m : null;
  const precips = Array.isArray(hourly.precipitation_probability)
    ? hourly.precipitation_probability
    : null;
  const winds = Array.isArray(hourly.wind_speed_10m) ? hourly.wind_speed_10m : null;
  const codes = Array.isArray(hourly.weather_code) ? hourly.weather_code : null;

  if (!times || !temps || !winds || !codes) return null;

  const index = times.findIndex((t) => String(t) === targetHourKey);
  if (index < 0) return null;

  const rawTemp = Number(temps[index]);
  const rawPrecip = precips ? Number(precips[index] ?? 0) : 0;
  const rawWind = Number(winds[index]);
  const rawCode = Number(codes[index]);

  if (!Number.isFinite(rawTemp) || !Number.isFinite(rawWind) || !Number.isFinite(rawCode)) {
    return null;
  }

  const tempF = Math.round(rawTemp);
  const precipProbability = Number.isFinite(rawPrecip)
    ? Math.max(0, Math.min(100, Math.round(rawPrecip)))
    : 0;
  const windMph = Math.max(0, Math.round(rawWind));
  const weatherCode = Math.round(rawCode);
  const condition = classifyWeatherCode(weatherCode);

  return {
    tempF,
    precipProbability,
    windMph,
    weatherCode,
    condition,
    isAdverse: isAdverseWeather({ precipProbability, windMph, condition }),
  };
}

function setCachedForecast(key: string, value: CourtWeatherForecast | null, nowMs: number) {
  if (weatherCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = weatherCache.keys().next().value;
    if (oldestKey) weatherCache.delete(oldestKey);
  }
  weatherCache.set(key, { value, expiresAt: nowMs + FORECAST_CACHE_TTL_MS });
}

export async function fetchHourlyWeatherForecast(
  latitude: number,
  longitude: number,
  playAtIso: string,
  options?: { now?: Date; fetchImpl?: typeof fetch },
): Promise<CourtWeatherForecast | null> {
  const playAt = new Date(playAtIso);
  if (Number.isNaN(playAt.getTime())) return null;

  const nowMs = (options?.now ?? new Date()).getTime();
  const diffMs = playAt.getTime() - nowMs;
  if (diffMs < -MAX_PAST_WINDOW_MS || diffMs > MAX_FORECAST_HORIZON_MS) {
    return null;
  }

  const targetHourKey = toNearestUtcHourKey(playAt);
  const cacheKey = `${latitude.toFixed(2)},${longitude.toFixed(2)},${targetHourKey}`;
  const cached = weatherCache.get(cacheKey);
  if (cached && cached.expiresAt > nowMs) {
    return cached.value;
  }

  const fetchFn = options?.fetchImpl ?? fetch;
  const url = new URL("https://api.open-meteo.com/v1/forecast");
  url.searchParams.set("latitude", latitude.toFixed(4));
  url.searchParams.set("longitude", longitude.toFixed(4));
  url.searchParams.set(
    "hourly",
    "temperature_2m,precipitation_probability,wind_speed_10m,weather_code",
  );
  url.searchParams.set("temperature_unit", "fahrenheit");
  url.searchParams.set("wind_speed_unit", "mph");
  url.searchParams.set("timezone", "UTC");
  url.searchParams.set("forecast_days", "16");

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 4500);
  try {
    const response = await fetchFn(url.toString(), {
      signal: controller.signal,
      headers: { Accept: "application/json" },
    });
    if (!response.ok) return null;
    const payload = await response.json();
    const forecast = parseOpenMeteoHourlyForecast(payload, targetHourKey);
    setCachedForecast(cacheKey, forecast, nowMs);
    return forecast;
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}
