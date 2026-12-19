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
  className = "",
}: {
  forecast: CourtWeatherForecast;
  uppercase?: boolean;
  className?: string;
}) {
  const isAdverse = forecast.isAdverse;

  return (
    <span
      data-testid="court-weather-pill"
      className={`inline-flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs leading-none tabular-nums ${
        isAdverse
          ? "rounded-lg border-2 border-black bg-[#fde047] px-2 py-1 text-black"
          : "text-neutral-600"
      } ${className}`}
    >
      <span className="inline-flex items-center gap-1 font-mono font-black text-black">
        <WeatherIcon condition={forecast.condition} className="h-3.5 w-3.5 shrink-0 stroke-[2.25]" />
        <span>{forecast.tempF}°</span>
      </span>
      <span className={isAdverse ? "font-bold text-black" : "font-semibold text-neutral-600"}>
        {forecast.precipProbability}% rain
      </span>
      <span className={isAdverse ? "font-bold text-black" : "font-semibold text-neutral-600"}>
        {forecast.windMph} mph
      </span>
    </span>
  );
}
