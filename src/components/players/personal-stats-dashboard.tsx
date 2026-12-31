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
      <span className="text-xs font-semibold leading-none text-neutral-500 tabular-nums">
        —
      </span>
    );
  }
  const magnitude = compact
    ? formatCompactNumber(value, decimals)
    : Math.abs(value).toFixed(decimals);
  if (value === 0) {
    return (
      <span className="text-xs font-semibold leading-none text-neutral-600 tabular-nums">
        → {magnitude}
        {suffix}
      </span>
    );
  }
  const positive = value > 0;
  return (
    <span
      className={`text-xs font-bold leading-none tabular-nums ${
        positive ? "text-emerald-700" : "text-rose-700"
      }`}
    >
      {positive ? "↑" : "↓"} {magnitude}
      {suffix}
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
  const winBarPercent = Math.min(100, Math.max(0, stats.winRate ?? 0));
  const expectedBarPercent =
    stats.expectedWinRate !== null
      ? Math.min(98, Math.max(2, stats.expectedWinRate))
      : null;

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
          {/* Hero Win Rate + Expected marker bar */}
          <DividedListRow className="py-3.5 space-y-2.5">
            <div className="flex items-baseline justify-between gap-2">
              <div className="flex items-baseline gap-2.5 min-w-0">
                <p className="font-display text-4xl font-black text-black tabular-nums leading-none">
                  {stats.winRate !== null ? `${stats.winRate}%` : "—"}
                </p>
                <span className="text-sm font-bold text-neutral-600 tabular-nums">
                  {stats.wins}W–{stats.losses}L
                </span>
              </div>

              <InlineTrend
                value={stats.winRateTrend}
                decimals={1}
                suffix="%"
                compact
                showEmptyDash={selectedRange !== "all"}
              />
            </div>

            <div className="relative h-3">
              <div className="h-full w-full rounded-full border-2 border-black bg-neutral-100 overflow-hidden">
                <div
                  className="h-full bg-accent transition-[width]"
                  style={{ width: `${winBarPercent}%` }}
                />
              </div>
              {expectedBarPercent !== null && (
                <span
                  aria-hidden="true"
                  title={`Expected win rate: ${stats.expectedWinRate}%`}
                  className="pointer-events-none absolute -top-1 -bottom-1 w-0.5 -translate-x-1/2 rounded-full bg-black"
                  style={{ left: `${expectedBarPercent}%` }}
                />
              )}
            </div>

            {stats.expectedWinRate !== null &&
              stats.ratedWinRate !== null &&
              stats.winRateVsExpected !== null && (
                <div className="flex items-center justify-between gap-2 text-xs leading-tight">
                  <span className="font-semibold text-neutral-600 tabular-nums">
                    {stats.ratedWinRate !== stats.winRate
                      ? `${stats.ratedWinRate}% rated · ${stats.expectedWinRate}% expected`
                      : `${stats.expectedWinRate}% expected`}
                  </span>
                  <span
                    className={`font-bold tabular-nums shrink-0 ${
                      stats.winRateVsExpected > 0
                        ? "text-emerald-700"
                        : stats.winRateVsExpected < 0
                          ? "text-rose-700"
                          : "text-neutral-600"
                    }`}
                  >
                    {formatSigned(stats.winRateVsExpected, 1, "%")} vs. expected
                  </span>
                </div>
              )}
          </DividedListRow>

          {/* Box-score stat rows */}
          <DividedListRow className="flex items-baseline justify-between gap-3 py-2.5">
            <span className="text-sm font-bold text-neutral-700">Avg Opp Rating</span>
            <div className="flex items-baseline gap-2.5 shrink-0">
              <span className="font-display text-2xl font-black text-black tabular-nums leading-none">
                {stats.avgOpponentDupr !== null ? stats.avgOpponentDupr.toFixed(2) : "—"}
              </span>
              {selectedRange !== "all" ? (
                <InlineTrend value={stats.avgOpponentDuprTrend} decimals={2} showEmptyDash />
              ) : (
                stats.avgOpponentDupr !== null && (
                  <span className="text-xs font-semibold text-neutral-600">DUPR</span>
                )
              )}
            </div>
          </DividedListRow>

          <DividedListRow className="flex items-baseline justify-between gap-3 py-2.5">
            <span className="text-sm font-bold text-neutral-700">Avg Point Diff</span>
            <div className="flex items-baseline gap-2.5 shrink-0">
              <span className="font-display text-2xl font-black text-black tabular-nums leading-none">
                {stats.avgMargin !== null ? formatSigned(stats.avgMargin, 1) : "—"}
              </span>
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
                  <span className="text-xs font-semibold text-neutral-600 tabular-nums">
                    {stats.avgScoreFor}–{stats.avgScoreAgainst}
                  </span>
                )
              )}
            </div>
          </DividedListRow>

          <DividedListRow className="flex items-baseline justify-between gap-3 py-2.5">
            <span className="text-sm font-bold text-neutral-700">vs. Stronger Opponents</span>
            <div className="flex items-baseline gap-2.5 shrink-0">
              <span className="font-display text-2xl font-black text-black tabular-nums leading-none">
                {stats.underdogWinRate !== null ? `${stats.underdogWinRate}%` : "—"}
              </span>
              {underdogTotal > 0 && (
                <span className="text-xs font-semibold text-neutral-600 tabular-nums">
                  {stats.underdogWins}W–{stats.underdogLosses}L
                </span>
              )}
            </div>
          </DividedListRow>

          <DividedListRow className="flex items-baseline justify-between gap-3 py-2.5">
            <span className="text-sm font-bold text-neutral-700">Close Games (±2 pts)</span>
            <div className="flex items-baseline gap-2.5 shrink-0">
              <span className="font-display text-2xl font-black text-black tabular-nums leading-none">
                {stats.closeWinRate !== null ? `${stats.closeWinRate}%` : "—"}
              </span>
              {closeTotal > 0 && (
                <span className="text-xs font-semibold text-neutral-600 tabular-nums">
                  {stats.closeWins}W–{stats.closeLosses}L
                </span>
              )}
            </div>
          </DividedListRow>

          <DividedListRow className="flex items-baseline justify-between gap-3 pt-2.5 pb-0">
            <span className="text-sm font-bold text-neutral-700">Play Streak</span>
            <div className="flex items-baseline gap-2.5 shrink-0">
              <span className="font-display text-2xl font-black text-black tabular-nums leading-none">
                {stats.activeWeekStreak > 0
                  ? `${stats.activeWeekStreak} ${stats.activeWeekStreak === 1 ? "wk" : "wks"}`
                  : stats.sessionsPlayed > 0
                    ? `${stats.sessionsPlayed} ${sessionLabel}`
                    : "—"}
              </span>
              <span className="text-xs font-semibold text-neutral-600 tabular-nums">
                {stats.sessionsPlayed > 0
                  ? `${stats.sessionsPlayed} ${sessionLabel} · ${stats.gamesPlayed} ${gameLabel}`
                  : `${stats.gamesPlayed} ${gameLabel}`}
              </span>
            </div>
          </DividedListRow>
        </DividedList>
      )}
    </section>
  );
}
