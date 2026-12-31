"use client";

import { useState } from "react";
import Link from "next/link";
import { SegmentedTabs, type SegmentedTabItem } from "@/components/ui";
import { ChevronRightIcon } from "@/components/ui/icons";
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

function InlineTrend({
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
    <p
      className={`font-mono text-xs font-bold leading-tight ${
        positive ? "text-emerald-700" : "text-rose-700"
      }`}
    >
      {positive ? "↑" : "↓"} {formatSigned(value, decimals, suffix)}
    </p>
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
    <div className="space-y-5" data-testid="personal-stats-dashboard">
      {/* Editorial flat-hairline Stats Card */}
      <section
        aria-label="Personal stats dashboard"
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
            <>
              {/* Top 3-column KPI strip separated by vertical hairlines */}
              <div className="grid grid-cols-3 divide-x divide-divider py-4">
                <div className="pr-3 space-y-1 min-w-0">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-neutral-600">
                    Win Rate
                  </p>
                  <p className="text-2xl sm:text-3xl font-black text-black tabular-nums leading-none">
                    {stats.winRate !== null ? `${stats.winRate}%` : "—"}
                  </p>
                  <InlineTrend value={stats.winRateTrend} decimals={1} suffix="%" />
                </div>

                <div className="px-3 space-y-1 min-w-0">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-neutral-600">
                    Games
                  </p>
                  <p className="text-2xl sm:text-3xl font-black text-black tabular-nums leading-none">
                    {stats.gamesPlayed}
                  </p>
                  <p className="font-mono text-xs font-semibold text-neutral-600 leading-tight">
                    {stats.wins}W–{stats.losses}L
                  </p>
                </div>

                <div className="pl-3 space-y-1 min-w-0">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-neutral-600">
                    Avg Margin
                  </p>
                  <p className="text-2xl sm:text-3xl font-black text-black tabular-nums leading-none">
                    {stats.avgMargin !== null ? formatSigned(stats.avgMargin, 1) : "—"}
                  </p>
                  {stats.avgMarginTrend !== null && stats.avgMarginTrend !== 0 ? (
                    <InlineTrend value={stats.avgMarginTrend} decimals={1} />
                  ) : (
                    stats.avgScoreFor !== null &&
                    stats.avgScoreAgainst !== null && (
                      <p className="font-mono text-xs font-semibold text-neutral-600 leading-tight">
                        {stats.avgScoreFor}–{stats.avgScoreAgainst}
                      </p>
                    )
                  )}
                </div>
              </div>

              {/* Bottom 2x2 hairline grid */}
              <div className="border-t-2 border-black divide-y divide-divider">
                <div className="grid grid-cols-2 divide-x divide-divider py-4">
                  <div className="pr-4 space-y-1 min-w-0">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-neutral-600">
                      Clutch (≤2 pts)
                    </p>
                    <p className="text-2xl font-black text-black tabular-nums leading-none">
                      {stats.clutchWinRate !== null ? `${stats.clutchWinRate}%` : "—"}
                    </p>
                    <p className="font-mono text-xs font-semibold text-neutral-600 leading-tight">
                      {clutchTotal > 0 ? `${stats.clutchWins}W–${stats.clutchLosses}L` : "No close games"}
                    </p>
                  </div>

                  <div className="pl-4 space-y-1 min-w-0">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-neutral-600">
                      Rating Trend
                    </p>
                    <p className="text-2xl font-black text-black tabular-nums leading-none">
                      {stats.ratingDeltaDupr !== null
                        ? formatSigned(stats.ratingDeltaDupr, 3)
                        : "—"}
                    </p>
                    <p className="font-mono text-xs font-semibold text-neutral-600 leading-tight">
                      {stats.peakDupr !== null ? `Peak ${stats.peakDupr.toFixed(3)}` : "No sessions"}
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-2 divide-x divide-divider pt-4 pb-1">
                  <div className="pr-4 space-y-1 min-w-0">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-neutral-600">
                      Best Streak
                    </p>
                    <p className="text-2xl font-black text-black tabular-nums leading-none">
                      {stats.longestWinStreak > 0 ? `${stats.longestWinStreak}W` : "—"}
                    </p>
                    <p className="font-mono text-xs font-semibold text-neutral-600 leading-tight">
                      {stats.mostGamesInDay > 0 ? `${stats.mostGamesInDay} max/day` : "—"}
                    </p>
                  </div>

                  <div className="pl-4 space-y-1 min-w-0">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-neutral-600">
                      Pickles (11–0)
                    </p>
                    <p className="text-2xl font-black text-black tabular-nums leading-none">
                      {stats.picklesDealt}
                    </p>
                    <p className="font-mono text-xs font-semibold text-neutral-600 leading-tight">
                      {stats.picklesReceived} received
                    </p>
                  </div>
                </div>
              </div>
            </>
          )}
        </div>
      </section>

      {/* Separate Editorial Partner Records Card */}
      {showPartners && stats.partnerRecords.length > 0 && (
        <section
          aria-label="Partner records"
          className="rounded-2xl border-2 border-black bg-surface p-5"
        >
          <div className="flex items-baseline justify-between gap-2 pb-3.5">
            <h2 className="font-subtitle text-sm sm:text-base font-extrabold text-black">
              Partner Records
            </h2>
            <span className="font-mono text-xs font-semibold text-neutral-600">
              {RANGE_LONG_LABELS[selectedRange]}
            </span>
          </div>

          <div className="border-t-2 border-black divide-y divide-divider">
            {stats.partnerRecords.slice(0, 3).map((partner) => (
              <Link
                key={partner.accountId}
                href={`/players/${encodeURIComponent(partner.username)}`}
                className="group flex items-center justify-between gap-3 py-3 first:pt-3.5 last:pb-0.5 hover:opacity-80 transition-opacity cursor-pointer"
              >
                <div className="min-w-0">
                  <p className="text-base font-extrabold text-black truncate leading-snug group-hover:underline">
                    {partner.name}
                  </p>
                  <p className="font-mono text-xs font-semibold text-neutral-600 truncate">
                    @{partner.username} · {partner.wins}W–{partner.losses}L
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="inline-flex items-center justify-center rounded-full border-2 border-black bg-accent px-3 py-0.5 font-mono text-xs font-black text-black">
                    {partner.winRate}%
                  </span>
                  <ChevronRightIcon className="h-4 w-4 stroke-[2.5] text-black group-hover:translate-x-0.5 transition-transform" />
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
