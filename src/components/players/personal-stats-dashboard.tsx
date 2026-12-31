"use client";

import { useState } from "react";
import Link from "next/link";
import { ChevronRightIcon } from "@/components/ui/icons";
import {
  STATS_TIME_RANGES,
  type PersonalStatsDashboardData,
  type StatsTimeRange,
} from "@/lib/players/stats-dashboard";

const RANGE_LABELS: Record<StatsTimeRange, string> = {
  "7d": "7D",
  "30d": "30D",
  "90d": "90D",
  all: "All",
};

const RANGE_LONG_LABELS: Record<StatsTimeRange, string> = {
  "7d": "last 7 days",
  "30d": "last 30 days",
  "90d": "last 90 days",
  all: "all time",
};

function formatSigned(value: number, decimals: number, suffix = ""): string {
  const fixed = Math.abs(value).toFixed(decimals);
  if (value > 0) return `+${fixed}${suffix}`;
  if (value < 0) return `-${fixed}${suffix}`;
  return `${fixed}${suffix}`;
}

function TrendPill({
  value,
  decimals = 1,
  suffix = "",
}: {
  readonly value: number | null;
  readonly decimals?: number;
  readonly suffix?: string;
}) {
  if (value === null || value === 0) return null;
  const positive = value > 0;
  return (
    <span
      className={`inline-flex items-center rounded-full border border-black px-1.5 py-0.5 font-mono text-[11px] font-black leading-none ${
        positive ? "bg-emerald-100 text-emerald-950" : "bg-rose-100 text-rose-950"
      }`}
    >
      {positive ? "↑" : "↓"} {formatSigned(value, decimals, suffix)}
    </span>
  );
}

export function PersonalStatsDashboard({
  data,
  showPartners = true,
}: {
  readonly data: PersonalStatsDashboardData;
  readonly showPartners?: boolean;
}) {
  const [selectedRange, setSelectedRange] = useState<StatsTimeRange>(data.defaultRange);
  const stats = data.ranges[selectedRange];
  const clutchTotal = stats.clutchWins + stats.clutchLosses;
  const hasAnyAllTimeGames = data.ranges.all.gamesPlayed > 0;

  return (
    <section
      aria-label="Personal stats dashboard"
      data-testid="personal-stats-dashboard"
      className="rounded-2xl border-2 border-black bg-surface p-5 space-y-4"
    >
      {/* Header + 7D / 30D / 90D / All switcher */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <h2 className="font-display text-xl sm:text-2xl font-black uppercase text-black leading-none">
          Stats Dashboard
        </h2>

        <div
          role="group"
          aria-label="Stats timeframe"
          data-testid="stats-range-switcher"
          className="inline-flex items-center gap-0.5 rounded-xl border-2 border-black bg-white p-0.5"
        >
          {STATS_TIME_RANGES.map((range) => {
            const active = selectedRange === range;
            return (
              <button
                key={range}
                type="button"
                aria-pressed={active}
                data-testid={`stats-range-${range}`}
                onClick={() => setSelectedRange(range)}
                className={`min-h-8 px-2.5 py-1 rounded-lg font-mono text-xs font-black transition-colors cursor-pointer ${
                  active
                    ? "bg-black text-accent"
                    : "bg-transparent text-neutral-700 hover:bg-neutral-100 hover:text-black"
                }`}
              >
                {RANGE_LABELS[range]}
              </button>
            );
          })}
        </div>
      </div>

      {stats.gamesPlayed === 0 ? (
        <div className="rounded-xl border-2 border-dashed border-black/30 bg-white p-5 text-center space-y-2.5">
          <p className="text-sm font-bold text-neutral-800">
            No games played in the {RANGE_LONG_LABELS[selectedRange]}.
          </p>
          {selectedRange !== "all" && hasAnyAllTimeGames && (
            <button
              type="button"
              onClick={() => setSelectedRange("all")}
              className="inline-flex items-center rounded-xl border-2 border-black bg-accent hover:bg-accent-hover px-3.5 py-1.5 text-xs font-black text-black shadow-[2px_2px_0px_0px_#000] active:translate-x-0.5 active:translate-y-0.5 active:shadow-none transition-[transform,background-color,box-shadow] cursor-pointer"
            >
              Show All Time
            </button>
          )}
        </div>
      ) : (
        <>
          {/* Primary 3-column KPI bar: Win Rate, Games Played, Avg Margin */}
          <div className="grid grid-cols-3 gap-2.5">
            <div className="rounded-xl border-2 border-black bg-white p-3 space-y-1">
              <p className="text-[11px] font-bold uppercase tracking-wide text-neutral-600">
                Win Rate
              </p>
              <p className="font-display text-2xl sm:text-3xl font-black text-black leading-none">
                {stats.winRate !== null ? `${stats.winRate}%` : "—"}
              </p>
              <div className="pt-0.5">
                <TrendPill value={stats.winRateTrend} decimals={1} suffix="%" />
              </div>
            </div>

            <div className="rounded-xl border-2 border-black bg-white p-3 space-y-1">
              <p className="text-[11px] font-bold uppercase tracking-wide text-neutral-600">
                Games
              </p>
              <p className="font-display text-2xl sm:text-3xl font-black text-black leading-none">
                {stats.gamesPlayed}
              </p>
              <p className="font-mono text-xs font-bold text-neutral-600">
                {stats.wins}W–{stats.losses}L
              </p>
            </div>

            <div className="rounded-xl border-2 border-black bg-white p-3 space-y-1">
              <p className="text-[11px] font-bold uppercase tracking-wide text-neutral-600">
                Avg Margin
              </p>
              <p className="font-display text-2xl sm:text-3xl font-black text-black leading-none">
                {stats.avgMargin !== null ? formatSigned(stats.avgMargin, 1) : "—"}
              </p>
              <div className="flex flex-wrap items-center gap-1 pt-0.5">
                <TrendPill value={stats.avgMarginTrend} decimals={1} />
                {stats.avgMarginTrend === null &&
                  stats.avgScoreFor !== null &&
                  stats.avgScoreAgainst !== null && (
                    <span className="font-mono text-[11px] font-bold text-neutral-600">
                      {stats.avgScoreFor}–{stats.avgScoreAgainst}
                    </span>
                  )}
              </div>
            </div>
          </div>

          {/* Score Margins, Streaks & Rating Trend 2x2 Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div className="rounded-xl border-2 border-black bg-white p-3">
              <p className="text-xs font-bold text-neutral-600">Clutch (≤2 pts)</p>
              <p className="mt-1 font-display text-xl sm:text-2xl font-black text-black leading-none">
                {stats.clutchWinRate !== null ? `${stats.clutchWinRate}%` : "—"}
              </p>
              <p className="mt-1 font-mono text-xs font-bold text-neutral-600">
                {clutchTotal > 0 ? `${stats.clutchWins}W–${stats.clutchLosses}L` : "No close games"}
              </p>
            </div>

            <div className="rounded-xl border-2 border-black bg-white p-3">
              <p className="text-xs font-bold text-neutral-600">Rating Trend</p>
              <p className="mt-1 font-display text-xl sm:text-2xl font-black text-black leading-none">
                {stats.ratingDeltaDupr !== null
                  ? formatSigned(stats.ratingDeltaDupr, 3)
                  : "—"}
              </p>
              <p className="mt-1 font-mono text-xs font-bold text-neutral-600">
                {stats.peakDupr !== null ? `Peak ${stats.peakDupr.toFixed(3)}` : "No sessions"}
              </p>
            </div>

            <div className="rounded-xl border-2 border-black bg-white p-3">
              <p className="text-xs font-bold text-neutral-600">Best Streak</p>
              <p className="mt-1 font-display text-xl sm:text-2xl font-black text-black leading-none">
                {stats.longestWinStreak > 0 ? `${stats.longestWinStreak}W` : "—"}
              </p>
              <p className="mt-1 font-mono text-xs font-bold text-neutral-600">
                {stats.mostGamesInDay > 0 ? `${stats.mostGamesInDay} max/day` : "—"}
              </p>
            </div>

            <div className="rounded-xl border-2 border-black bg-white p-3">
              <p className="text-xs font-bold text-neutral-600">Pickles (11–0)</p>
              <p className="mt-1 font-display text-xl sm:text-2xl font-black text-black leading-none">
                {stats.picklesDealt}
              </p>
              <p className="mt-1 font-mono text-xs font-bold text-neutral-600">
                {stats.picklesReceived} received
              </p>
            </div>
          </div>

          {/* Partner Records for the selected timeframe */}
          {showPartners && stats.partnerRecords.length > 0 && (
            <div className="space-y-2 pt-1">
              <div className="flex items-baseline justify-between gap-2">
                <h3 className="font-display text-base font-black uppercase text-black">
                  Partner Records
                </h3>
                <span className="font-mono text-xs font-bold text-neutral-600">
                  {RANGE_LONG_LABELS[selectedRange]}
                </span>
              </div>
              <div className="space-y-2">
                {stats.partnerRecords.slice(0, 3).map((partner) => (
                  <Link
                    key={partner.accountId}
                    href={`/players/${encodeURIComponent(partner.username)}`}
                    className="group flex items-center justify-between gap-3 rounded-xl border-2 border-black bg-white px-3.5 py-2 shadow-[2px_2px_0px_0px_#000] hover:bg-neutral-50 active:translate-x-0.5 active:translate-y-0.5 active:shadow-none transition-[transform,background-color,box-shadow] cursor-pointer"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-black truncate">{partner.name}</p>
                      <p className="font-mono text-xs font-bold text-neutral-600 truncate">
                        @{partner.username} · {partner.wins}W–{partner.losses}L
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="rounded-full border-2 border-black bg-accent-soft px-2.5 py-0.5 font-mono text-xs font-black text-black">
                        {partner.winRate}%
                      </span>
                      <ChevronRightIcon className="h-4 w-4 stroke-[2.5] text-neutral-600 group-hover:text-black" />
                    </div>
                  </Link>
                ))}
              </div>
            </div>
          )}
        </>
      )}
    </section>
  );
}
