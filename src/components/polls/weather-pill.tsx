"use client";

import React from "react";
import type { CourtWeatherForecast, WeatherCondition } from "@/lib/polls/weather";
import { WindMark } from "@/components/moments/wind-mark";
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
  return (
    <span
      data-testid="court-weather-pill"
      className={`inline-flex flex-wrap items-center gap-x-2.5 gap-y-0.5 rounded-lg border-2 border-black bg-warning px-2 py-1 text-xs leading-none text-black tabular-nums ${className}`}
    >
      <span className="inline-flex items-center gap-1 font-mono font-black text-black">
        <WeatherIcon condition={forecast.condition} className="h-3.5 w-3.5 shrink-0 stroke-[2.25]" />
        <span>{forecast.tempF}°</span>
      </span>
      <span className="font-bold text-black">
        {forecast.precipProbability}% rain
      </span>
      <span className="inline-flex items-center gap-1 font-bold text-black">
        <WindMark mph={forecast.windMph} />
        {forecast.windMph} mph
      </span>
    </span>
  );
}
