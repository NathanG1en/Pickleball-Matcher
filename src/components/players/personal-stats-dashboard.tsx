"use client";

import { useState } from "react";
import { DividedList, DividedListRow, SegmentedTabs, type SegmentedTabItem } from "@/components/ui";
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

function InlineTrend({
  value,
  decimals = 1,
  suffix = "",
  compact = false,
  showEmptyDash = false,
}: {
  readonly value: number | null;
  readonly decimals?: number;
  readonly suffix?: string;
  readonly compact?: boolean;
  readonly showEmptyDash?: boolean;
}) {
  if (value === null) {
    if (!showEmptyDash) return null;
    return (
      <p className="font-mono text-xs font-semibold leading-tight text-neutral-600">
        —
      </p>
    );
  }
  const magnitude = compact
    ? formatCompactNumber(value, decimals)
    : Math.abs(value).toFixed(decimals);
  if (value === 0) {
    return (
      <p className="font-mono text-xs font-semibold leading-tight text-neutral-600">
        → {magnitude}
        {suffix}
      </p>
    );
  }
  const positive = value > 0;
  return (
    <p
      className={`font-mono text-xs font-bold leading-tight ${
        positive ? "text-emerald-700" : "text-rose-700"
      }`}
    >
      {positive ? "↑" : "↓"} {magnitude}
      {suffix}
    </p>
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
      className="space-y-3 rounded-2xl border-2 border-black bg-surface p-5"
    >
      <div className="flex items-center justify-between gap-2">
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

      {stats.gamesPlayed === 0 ? (
        <div className="border-t-2 border-neutral-100 py-5 text-center space-y-2.5">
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
        <DividedList>
          {/* Row 1: Full-width hero Win Rate */}
          <DividedListRow className="space-y-1.5">
            <p className="text-[11px] font-bold uppercase tracking-wider text-neutral-600">
              Win Rate
            </p>
            <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
              <div className="flex items-baseline gap-2.5">
                <p className="text-3xl font-black text-black tabular-nums leading-none">
                  {stats.winRate !== null ? `${stats.winRate}%` : "—"}
                </p>
                <InlineTrend
                  value={stats.winRateTrend}
                  decimals={1}
                  suffix="%"
                  compact
                  showEmptyDash={selectedRange !== "all"}
                />
              </div>
              <p className="font-mono text-xs font-semibold text-neutral-600 leading-tight">
                {stats.wins}W–{stats.losses}L
              </p>
            </div>
          </DividedListRow>

          {/* Row 2: 2-column Avg Opp Rating & Avg Point Diff */}
          <DividedListRow className="grid grid-cols-2 divide-x-2 divide-neutral-100">
            <div className="pr-4 space-y-1 min-w-0">
              <p className="text-[11px] font-bold uppercase tracking-wider text-neutral-600">
                Avg Opp Rating
              </p>
              <p className="text-2xl font-black text-black tabular-nums leading-none">
                {stats.avgOpponentDupr !== null ? stats.avgOpponentDupr.toFixed(2) : "—"}
              </p>
              {selectedRange !== "all" ? (
                <InlineTrend value={stats.avgOpponentDuprTrend} decimals={2} showEmptyDash />
              ) : (
                <p className="font-mono text-xs font-semibold text-neutral-600 leading-tight">
                  {stats.avgOpponentDupr !== null ? "DUPR avg" : "No rated"}
                </p>
              )}
            </div>

            <div className="pl-4 space-y-1 min-w-0">
              <p className="text-[11px] font-bold uppercase tracking-wider text-neutral-600">
                Avg Point Diff
              </p>
              <p className="text-2xl font-black text-black tabular-nums leading-none">
                {stats.avgMargin !== null ? formatSigned(stats.avgMargin, 1) : "—"}
              </p>
              {selectedRange !== "all" ? (
                <InlineTrend
                  value={stats.avgMarginTrend}
                  decimals={1}
                  suffix=" pts"
                  compact
                  showEmptyDash
                />
              ) : (
                stats.avgScoreFor !== null &&
                stats.avgScoreAgainst !== null && (
                  <p className="font-mono text-xs font-semibold text-neutral-600 leading-tight">
                    {stats.avgScoreFor}–{stats.avgScoreAgainst} avg
                  </p>
                )
              )}
            </div>
          </DividedListRow>

          {/* Row 3: Full-width Actual vs. Expected Performance formula */}
          <DividedListRow className="space-y-2">
            <p className="text-[11px] font-bold uppercase tracking-wider text-neutral-600">
              Actual vs. Expected Performance
            </p>
            {stats.expectedWinRate !== null &&
            stats.ratedWinRate !== null &&
            stats.winRateVsExpected !== null ? (
              <div className="flex items-end justify-between gap-2">
                <div className="space-y-0.5 min-w-0">
                  <p className="font-mono text-[10px] font-bold uppercase tracking-wider text-neutral-600">
                    Expected
                  </p>
                  <p className="text-xl sm:text-2xl font-black text-neutral-700 tabular-nums leading-none">
                    {stats.expectedWinRate}%
                  </p>
                </div>

                <span
                  aria-hidden="true"
                  className="font-mono text-sm font-bold text-neutral-500 pb-0.5"
                >
                  →
                </span>

                <div className="space-y-0.5 min-w-0">
                  <p className="font-mono text-[10px] font-bold uppercase tracking-wider text-neutral-600">
                    Actual
                  </p>
                  <p className="text-xl sm:text-2xl font-black text-black tabular-nums leading-none">
                    {stats.ratedWinRate}%
                  </p>
                </div>

                <span
                  aria-hidden="true"
                  className="font-mono text-sm font-bold text-neutral-500 pb-0.5"
                >
                  =
                </span>

                <div className="space-y-0.5 min-w-0 text-right">
                  <p className="font-mono text-[10px] font-bold uppercase tracking-wider text-neutral-600">
                    Diff
                  </p>
                  <p
                    className={`text-xl sm:text-2xl font-black tabular-nums leading-none ${
                      stats.winRateVsExpected > 0
                        ? "text-emerald-700"
                        : stats.winRateVsExpected < 0
                          ? "text-rose-700"
                          : "text-black"
                    }`}
                  >
                    {formatSigned(stats.winRateVsExpected, 1, "%")}
                  </p>
                </div>
              </div>
            ) : (
              <p className="font-mono text-xs font-semibold text-neutral-600 leading-tight">
                No rated games
              </p>
            )}
          </DividedListRow>

          {/* Row 4: 2-column vs. Stronger Opponents & Close Games */}
          <DividedListRow className="grid grid-cols-2 divide-x-2 divide-neutral-100">
            <div className="pr-4 space-y-1 min-w-0">
              <p className="text-[11px] font-bold uppercase tracking-wider text-neutral-600">
                vs. Stronger Opponents
              </p>
              <p className="text-2xl font-black text-black tabular-nums leading-none">
                {stats.underdogWinRate !== null ? `${stats.underdogWinRate}%` : "—"}
              </p>
              <p className="font-mono text-xs font-semibold text-neutral-600 leading-tight">
                {underdogTotal > 0
                  ? `${stats.underdogWins}W–${stats.underdogLosses}L`
                  : "None yet"}
              </p>
            </div>

            <div className="pl-4 space-y-1 min-w-0">
              <p className="text-[11px] font-bold uppercase tracking-wider text-neutral-600">
                Close Games (±2 pts)
              </p>
              <p className="text-2xl font-black text-black tabular-nums leading-none">
                {stats.closeWinRate !== null ? `${stats.closeWinRate}%` : "—"}
              </p>
              <p className="font-mono text-xs font-semibold text-neutral-600 leading-tight">
                {closeTotal > 0
                  ? `${stats.closeWins}W–${stats.closeLosses}L`
                  : "None yet"}
              </p>
            </div>
          </DividedListRow>

          {/* Row 5: Full-width Play Streak */}
          <DividedListRow className="pb-0 space-y-1">
            <p className="text-[11px] font-bold uppercase tracking-wider text-neutral-600">
              Play Streak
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
                  ? `${stats.sessionsPlayed} ${sessionLabel} · ${stats.gamesPlayed} ${gameLabel}`
                  : `${stats.gamesPlayed} ${gameLabel}`}
              </p>
            </div>
          </DividedListRow>
        </DividedList>
      )}
    </section>
  );
}
