"use client";

import React from "react";
import type { CourtWeatherForecast, WeatherCondition } from "@/lib/polls/weather";
import {
  CloudIcon,
  CloudLightningIcon,
  CloudRainIcon,
  CloudSnowIcon,
  CloudSunIcon,
  SunIcon,
} from "@/components/ui/icons";

function WeatherIcon({
  condition,
  className = "h-4 w-4 shrink-0",
}: {
  condition: WeatherCondition;
  className?: string;
}) {
  switch (condition) {
    case "clear":
      return <SunIcon className={className} />;
    case "partly_cloudy":
      return <CloudSunIcon className={className} />;
    case "cloudy":
    case "fog":
      return <CloudIcon className={className} />;
    case "rain":
      return <CloudRainIcon className={className} />;
    case "storm":
      return <CloudLightningIcon className={className} />;
    case "snow":
      return <CloudSnowIcon className={className} />;
  }
}

export function WeatherPill({
  forecast,
  uppercase = false,
  className = "",
}: {
  forecast: CourtWeatherForecast;
  uppercase?: boolean;
  className?: string;
}) {
  const rainLabel = uppercase ? "RAIN" : "rain";
  const windLabel = uppercase ? "MPH" : "mph";

  return (
    <span
      data-testid="court-weather-pill"
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1 text-xs leading-none tabular-nums ${
        forecast.isAdverse
          ? "border-2 border-black bg-[#fef08a] font-black text-black"
          : "border border-neutral-400 bg-white font-bold text-black"
      } ${uppercase ? "tracking-wide uppercase" : ""} ${className}`}
    >
      <WeatherIcon condition={forecast.condition} className="h-3.5 w-3.5 shrink-0 stroke-[2.25]" />
      <span>
        {forecast.tempF}°F · {forecast.precipProbability}% {rainLabel} · {forecast.windMph}{" "}
        {windLabel}
      </span>
    </span>
  );
}
