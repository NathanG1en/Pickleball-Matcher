import { describe, expect, it } from "vitest";
import {
  buildExternalMapUrl,
  formatDistanceMiles,
  haversineDistanceMiles,
} from "@/lib/polls/location";
import {
  classifyWeatherCode,
  isAdverseWeather,
  parseOpenMeteoHourlyForecast,
  toNearestUtcHourKey,
} from "@/lib/polls/weather";
import { pollOptionInputSchema } from "@/lib/polls/validation";

describe("court poll location helpers", () => {
  it("computes accurate Haversine distance in miles", () => {
    // Durham downtown to Southern Boundaries Park (~3.5 mi)
    const miles = haversineDistanceMiles(
      { latitude: 35.994, longitude: -78.8986 },
      { latitude: 35.9462, longitude: -78.9182 },
    );
    expect(miles).toBeGreaterThan(3.0);
    expect(miles).toBeLessThan(4.0);
  });

  it("formats distances cleanly in short and away styles", () => {
    expect(formatDistanceMiles(0.02, "short")).toBe("0.1 mi");
    expect(formatDistanceMiles(3.24, "short")).toBe("3.2 mi");
    expect(formatDistanceMiles(3.24, "away")).toBe("3.2 mi away");
    expect(formatDistanceMiles(14.7, "away")).toBe("15 mi away");
  });

  it("builds Google Maps and Apple Maps turn-by-turn direction URLs", () => {
    const googleCoords = buildExternalMapUrl({
      courtName: "Riverfront Park",
      address: "800 E Main St, Durham",
      latitude: 35.994,
      longitude: -78.8986,
      preferAppleMaps: false,
    });
    expect(googleCoords).toBe("https://www.google.com/maps/dir/?api=1&destination=35.994,-78.8986");

    const appleCoords = buildExternalMapUrl({
      courtName: "Riverfront Park",
      address: "800 E Main St, Durham",
      latitude: 35.994,
      longitude: -78.8986,
      preferAppleMaps: true,
    });
    expect(appleCoords).toBe(
      "https://maps.apple.com/?daddr=35.994,-78.8986&q=Riverfront%20Park",
    );

    const legacyFallback = buildExternalMapUrl({
      courtName: "Legacy Court",
      mapUrl: "https://maps.google.com/?q=legacy",
      preferAppleMaps: false,
    });
    expect(legacyFallback).toBe("https://maps.google.com/?q=legacy");

    const nameOnly = buildExternalMapUrl({
      courtName: "Whippoorwill Park",
      preferAppleMaps: false,
    });
    expect(nameOnly).toBe(
      "https://www.google.com/maps/dir/?api=1&destination=Whippoorwill%20Park",
    );
  });

  it("validates structured location coordinates together on poll options", () => {
    const valid = pollOptionInputSchema.safeParse({
      courtName: "Riverfront Park",
      address: "800 E Main St, Durham",
      latitude: 35.994,
      longitude: -78.8986,
    });
    expect(valid.success).toBe(true);

    const invalid = pollOptionInputSchema.safeParse({
      courtName: "Riverfront Park",
      latitude: 35.994,
    });
    expect(invalid.success).toBe(false);
  });
});

describe("court poll weather helpers", () => {
  it("classifies WMO weather codes and adverse pickleball conditions", () => {
    expect(classifyWeatherCode(0)).toBe("clear");
    expect(classifyWeatherCode(2)).toBe("partly_cloudy");
    expect(classifyWeatherCode(61)).toBe("rain");
    expect(classifyWeatherCode(95)).toBe("storm");

    expect(
      isAdverseWeather({ precipProbability: 10, windMph: 6, condition: "partly_cloudy" }),
    ).toBe(false);
    expect(
      isAdverseWeather({ precipProbability: 45, windMph: 12, condition: "rain" }),
    ).toBe(true);
    expect(
      isAdverseWeather({ precipProbability: 10, windMph: 18, condition: "clear" }),
    ).toBe(true);
  });

  it("rounds timestamps to nearest UTC hour and parses Open-Meteo hourly forecast", () => {
    const hourKey = toNearestUtcHourKey(new Date("2026-12-20T18:35:00Z"));
    expect(hourKey).toBe("2026-12-20T19:00");

    const parsed = parseOpenMeteoHourlyForecast(
      {
        hourly: {
          time: ["2026-12-20T18:00", "2026-12-20T19:00"],
          temperature_2m: [61.2, 58.7],
          precipitation_probability: [10, 45],
          wind_speed_10m: [6.4, 12.1],
          weather_code: [2, 61],
        },
      },
      "2026-12-20T19:00",
    );

    expect(parsed).toEqual({
      tempF: 59,
      precipProbability: 45,
      windMph: 12,
      weatherCode: 61,
      condition: "rain",
      isAdverse: true,
    });
  });
});
