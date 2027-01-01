"use client";

import { useState } from "react";
import { DividedList, DividedListRow } from "@/components/ui/divided-list";
import { ShowMoreToggle } from "@/components/ui/show-more-toggle";
import type { RecentGameResult } from "@/lib/players/stats-dashboard";

const INITIAL_VISIBLE_COUNT = 4;

const SHORT_MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
] as const;

function formatShortUtcDate(date: Date): string {
  return `${SHORT_MONTHS[date.getUTCMonth()]} ${date.getUTCDate()}`;
}

export function RecentResultsCard({
  games,
}: {
  readonly games: readonly RecentGameResult[];
}) {
  const [expanded, setExpanded] = useState(false);
  const canCollapse = games.length > INITIAL_VISIBLE_COUNT;
  const visibleGames =
    canCollapse && !expanded ? games.slice(0, INITIAL_VISIBLE_COUNT) : games;

  return (
    <section
      aria-label="Recent results"
      data-testid="recent-results-card"
      className="space-y-3 rounded-2xl border-2 border-black bg-surface p-5"
    >
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-subtitle text-sm sm:text-base font-extrabold text-black">
          Recent Results
        </h2>
      </div>

      {games.length === 0 ? (
        <p className="text-sm font-bold text-neutral-600">
          No recent games yet.
        </p>
      ) : (
        <>
          <DividedList as="ul" columns={2} id="recent-results-list">
            {visibleGames.map((game) => {
              const opponentText =
                game.opponents.length > 0
                  ? `vs. ${game.opponents.join(" & ")}`
                  : "Opponents unavailable";
              const metaParts = [
                game.partner ? `w/ ${game.partner}` : null,
                formatShortUtcDate(game.completedAt),
              ].filter(Boolean);

              return (
                <DividedListRow
                  key={game.matchId}
                  as="li"
                  className="flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      aria-label={game.won ? "Win" : "Loss"}
                      className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md border text-[11px] font-black leading-none ${
                        game.won
                          ? "border-black bg-accent text-black"
                          : "border-black/30 bg-white text-neutral-700"
                      }`}
                    >
                      {game.won ? "W" : "L"}
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold text-black leading-tight">
                        {opponentText}
                      </p>
                      <p className="truncate font-mono text-[11px] font-semibold text-neutral-600 leading-tight mt-0.5">
                        {metaParts.join(" · ")}
                      </p>
                    </div>
                  </div>

                  <p className="shrink-0 font-mono text-sm font-black text-black tabular-nums">
                    {game.ownScore}–{game.oppScore}
                  </p>
                </DividedListRow>
              );
            })}
          </DividedList>

          {canCollapse && (
            <ShowMoreToggle
              variant="solid"
              expanded={expanded}
              onToggle={() => setExpanded((prev) => !prev)}
              collapsedLabel={`View all ${games.length} games`}
              expandedLabel="Show fewer"
              ariaControls="recent-results-list"
              testId="recent-results-toggle"
            />
          )}
        </>
      )}
    </section>
  );
}
