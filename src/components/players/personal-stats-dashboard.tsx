"use client";

import { useState } from "react";
import { SegmentedTabs, type SegmentedTabItem } from "@/components/ui";
import {
  STATS_TIME_RANGES,
  type PersonalStatsDashboardData,
  type StatsTimeRange,
} from "@/lib/players/stats-dashboard";

const RANGE_LABELS: Record<StatsTimeRange, string> = {
  "7d": "W",
  "30d": "M",
  "90d": "3M",
  all: "All",
};

const RANGE_ARIA_LABELS: Record<StatsTimeRange, string> = {
  "7d": "Week",
  "30d": "Month",
  "90d": "3 Months",
  all: "All time",
};

const RANGE_TAB_ITEMS: readonly SegmentedTabItem<StatsTimeRange>[] = STATS_TIME_RANGES.map(
  (range) => ({
    value: range,
    label: RANGE_LABELS[range],
    ariaLabel: RANGE_ARIA_LABELS[range],
    testId: `stats-range-${range}`,
  }),
);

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

function formatCompactNumber(value: number, decimals: number): string {
  const fixed = Math.abs(value).toFixed(decimals);
  return fixed.endsWith(".0") ? fixed.slice(0, -2) : fixed;
}

function formatRecord(wins: number, losses: number): string {
  const wLabel = wins === 1 ? "win" : "wins";
  const lLabel = losses === 1 ? "loss" : "losses";
  return `${wins} ${wLabel} · ${losses} ${lLabel}`;
}

function InlineTrend({
  value,
  decimals = 1,
  unit = "",
  compact = false,
}: {
  readonly value: number | null;
  readonly decimals?: number;
  readonly unit?: string;
  readonly compact?: boolean;
}) {
  if (value === null || value === 0) return null;
  const positive = value > 0;
  const magnitude = compact
    ? formatCompactNumber(value, decimals)
    : Math.abs(value).toFixed(decimals);
  const unitSuffix = unit ? ` ${unit}` : "";
  return (
    <p
      className={`font-mono text-xs font-bold leading-tight ${
        positive ? "text-emerald-700" : "text-rose-700"
      }`}
    >
      {positive ? "↑" : "↓"} {magnitude}
      {unitSuffix} vs. prior
    </p>
  );
}

function RatingPerformanceBadge({ delta }: { readonly delta: number }) {
  if (delta > 0.5) {
    return (
      <span className="font-mono text-xs font-bold text-emerald-700">
        Above rating
      </span>
    );
  }
  if (delta < -0.5) {
    return (
      <span className="font-mono text-xs font-bold text-rose-700">
        Below rating
      </span>
    );
  }
  return (
    <span className="font-mono text-xs font-semibold text-neutral-600">
      On par with rating
    </span>
  );
}

export function PersonalStatsDashboard({
  data,
}: {
  readonly data: PersonalStatsDashboardData;
}) {
  const [selectedRange, setSelectedRange] = useState<StatsTimeRange>(data.defaultRange);
  const stats = data.ranges[selectedRange];
  const closeTotal = stats.closeWins + stats.closeLosses;
  const underdogTotal = stats.underdogWins + stats.underdogLosses;
  const hasAnyAllTimeGames = data.ranges.all.gamesPlayed > 0;
  const sessionLabel = stats.sessionsPlayed === 1 ? "session" : "sessions";
  const gameLabel = stats.gamesPlayed === 1 ? "game" : "games";

  return (
    <section
      aria-label="Personal stats dashboard"
      data-testid="personal-stats-dashboard"
      className="rounded-2xl border-2 border-black bg-surface p-5"
    >
      <div className="flex items-center justify-between gap-2 pb-3.5">
        <h2 className="font-subtitle text-sm sm:text-base font-extrabold text-black">
          Stats
        </h2>

        <SegmentedTabs
          size="xs"
          fullWidth={false}
          ariaLabel="Stats timeframe"
          dataTestId="stats-range-switcher"
          items={RANGE_TAB_ITEMS}
          value={selectedRange}
          onChange={setSelectedRange}
        />
      </div>

      <div className="border-t-2 border-black">
        {stats.gamesPlayed === 0 ? (
          <div className="py-6 text-center space-y-2.5">
            <p className="text-sm font-bold text-neutral-700">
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
          <div className="divide-y divide-divider">
            {/* Row 1: Full-width hero Win Percentage */}
            <div className="py-4 space-y-1.5">
              <p className="text-[11px] font-bold uppercase tracking-wider text-neutral-600">
                Win Percentage
              </p>
              <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                <p className="text-3xl font-black text-black tabular-nums leading-none">
                  {stats.winRate !== null ? `${stats.winRate}%` : "—"}
                </p>
                <p className="font-mono text-xs font-semibold text-neutral-600 leading-tight">
                  {formatRecord(stats.wins, stats.losses)}
                </p>
              </div>
              {stats.winRateTrend !== null && stats.winRateTrend !== 0 && (
                <p
                  className={`font-mono text-xs font-bold leading-tight ${
                    stats.winRateTrend > 0 ? "text-emerald-700" : "text-rose-700"
                  }`}
                >
                  {stats.winRateTrend > 0 ? "↑" : "↓"}{" "}
                  {formatCompactNumber(stats.winRateTrend, 1)} percentage points vs. previous period
                </p>
              )}
            </div>

            {/* Row 2: 2-column Opponent Rating & Point Differential */}
            <div className="grid grid-cols-2 divide-x divide-divider py-4">
              <div className="pr-4 space-y-1 min-w-0">
                <p className="text-[11px] font-bold uppercase tracking-wider text-neutral-600">
                  Average Opponent Rating
                </p>
                <p className="text-2xl font-black text-black tabular-nums leading-none">
                  {stats.avgOpponentDupr !== null ? stats.avgOpponentDupr.toFixed(2) : "—"}
                </p>
                {stats.avgOpponentDuprTrend !== null && stats.avgOpponentDuprTrend !== 0 ? (
                  <InlineTrend value={stats.avgOpponentDuprTrend} decimals={2} />
                ) : (
                  <p className="font-mono text-xs font-semibold text-neutral-600 leading-tight">
                    {stats.avgOpponentDupr !== null ? "DUPR average" : "No rated games"}
                  </p>
                )}
              </div>

              <div className="pl-4 space-y-1 min-w-0">
                <p className="text-[11px] font-bold uppercase tracking-wider text-neutral-600">
                  Average Point Differential
                </p>
                <p className="text-2xl font-black text-black tabular-nums leading-none">
                  {stats.avgMargin !== null ? formatSigned(stats.avgMargin, 1) : "—"}
                </p>
                {stats.avgMarginTrend !== null && stats.avgMarginTrend !== 0 ? (
                  <InlineTrend value={stats.avgMarginTrend} decimals={1} unit="pts" compact />
                ) : (
                  stats.avgScoreFor !== null &&
                  stats.avgScoreAgainst !== null && (
                    <p className="font-mono text-xs font-semibold text-neutral-600 leading-tight">
                      {stats.avgScoreFor}–{stats.avgScoreAgainst} avg score
                    </p>
                  )
                )}
              </div>
            </div>

            {/* Row 3: Full-width Performance vs. Rating */}
            <div className="py-4 space-y-1.5">
              <p className="text-[11px] font-bold uppercase tracking-wider text-neutral-600">
                Performance vs. Rating
              </p>
              <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                <p className="text-2xl font-black text-black tabular-nums leading-none">
                  {stats.winRateVsExpected !== null
                    ? formatSigned(stats.winRateVsExpected, 1, "%")
                    : "—"}
                </p>
                {stats.winRateVsExpected !== null && (
                  <RatingPerformanceBadge delta={stats.winRateVsExpected} />
                )}
              </div>
              <p className="font-mono text-xs font-semibold text-neutral-600 leading-tight">
                {stats.ratedWinRate !== null && stats.expectedWinRate !== null
                  ? `Won ${stats.ratedWinRate}% · ratings predicted ${stats.expectedWinRate}%`
                  : "No rated games"}
              </p>
            </div>

            {/* Row 4: 2-column Against Stronger Players & Close Games */}
            <div className="grid grid-cols-2 divide-x divide-divider py-4">
              <div className="pr-4 space-y-1 min-w-0">
                <p className="text-[11px] font-bold uppercase tracking-wider text-neutral-600">
                  Against Stronger Players
                </p>
                <p className="text-2xl font-black text-black tabular-nums leading-none">
                  {stats.underdogWinRate !== null ? `${stats.underdogWinRate}%` : "—"}
                </p>
                <p className="font-mono text-xs font-semibold text-neutral-600 leading-tight">
                  {underdogTotal > 0
                    ? formatRecord(stats.underdogWins, stats.underdogLosses)
                    : "No games yet"}
                </p>
              </div>

              <div className="pl-4 space-y-1 min-w-0">
                <p className="text-[11px] font-bold uppercase tracking-wider text-neutral-600">
                  Close Games (≤2 pts)
                </p>
                <p className="text-2xl font-black text-black tabular-nums leading-none">
                  {stats.closeWinRate !== null ? `${stats.closeWinRate}%` : "—"}
                </p>
                <p className="font-mono text-xs font-semibold text-neutral-600 leading-tight">
                  {closeTotal > 0
                    ? formatRecord(stats.closeWins, stats.closeLosses)
                    : "No close games"}
                </p>
              </div>
            </div>

            {/* Row 5: Full-width Playing Streak */}
            <div className="py-4 space-y-1">
              <p className="text-[11px] font-bold uppercase tracking-wider text-neutral-600">
                Playing Streak
              </p>
              <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                <p className="text-2xl font-black text-black tabular-nums leading-none">
                  {stats.activeWeekStreak > 0
                    ? `${stats.activeWeekStreak} ${stats.activeWeekStreak === 1 ? "week" : "weeks"}`
                    : stats.sessionsPlayed > 0
                      ? `${stats.sessionsPlayed} ${sessionLabel}`
                      : "—"}
                </p>
                <p className="font-mono text-xs font-semibold text-neutral-600 leading-tight">
                  {stats.sessionsPlayed > 0
                    ? `${stats.sessionsPlayed} ${sessionLabel} · ${stats.gamesPlayed} ${gameLabel} played`
                    : `${stats.gamesPlayed} ${gameLabel} played`}
                </p>
              </div>
            </div>

            {stats.recentResults.length > 0 && (
              <div className="pt-3.5 flex items-center justify-between gap-2">
                <p className="text-[11px] font-bold uppercase tracking-wider text-neutral-600 shrink-0">
                  Recent Form
                </p>
                <div
                  className="flex items-center gap-1"
                  aria-label={`Recent form: ${stats.recentResults.join(", ")}`}
                >
                  {stats.recentResults.map((result, idx) => (
                    <span
                      key={`${result}-${idx}`}
                      className={`inline-flex h-5 w-5 items-center justify-center rounded-md border text-[10px] font-black leading-none ${
                        result === "W"
                          ? "border-black bg-accent text-black"
                          : "border-black/30 bg-white text-neutral-600"
                      }`}
                    >
                      {result}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
