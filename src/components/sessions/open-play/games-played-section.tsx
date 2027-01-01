"use client";

import type { ReactNode } from "react";
import { CompletedSessionEmptyState } from "@/components/sessions/session-summary-parts";
import type { NumberedGame } from "@/lib/open-play/open-play-games";

/**
 * Games Played: the heading, the All / My Games filter, and the list. `renderGame` draws each
 * game, as its card or, while it is being edited, its edit form.
 */
export function GamesPlayedSection({
  isSessionActive = true,
  completedCount,
  totalCount,
  showFilter,
  filter,
  onFilterChange,
  visibleGames,
  renderGame,
}: {
  isSessionActive?: boolean;
  completedCount: number;
  totalCount: number;
  showFilter: boolean;
  filter: "all" | "my_games";
  onFilterChange: (filter: "all" | "my_games") => void;
  visibleGames: readonly NumberedGame[];
  renderGame: (game: NumberedGame) => ReactNode;
}) {
  const filterButtonClass = (active: boolean) =>
    `px-3 py-1 rounded-lg text-xs font-black transition-colors cursor-pointer ${
      active ? "bg-black text-white" : "text-neutral-600 hover:text-black"
    }`;
  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2.5">
            <span
              className="inline-block w-1.5 h-6 rounded-full bg-accent border border-black shrink-0"
              aria-hidden="true"
            />
            <h2 className="font-display text-2xl font-black uppercase tracking-tight text-black leading-none">
              Games Played
            </h2>
          </div>
          <p className="text-xs font-bold text-neutral-700 pl-4">
            {completedCount} completed game{completedCount === 1 ? "" : "s"}
          </p>
        </div>
        {showFilter && (
          <div className="inline-flex rounded-xl border-2 border-black bg-white p-0.5" role="group" aria-label="Filter games">
            <button
              type="button"
              onClick={() => onFilterChange("all")}
              aria-pressed={filter === "all"}
              className={filterButtonClass(filter === "all")}
            >
              All ({totalCount})
            </button>
            <button
              type="button"
              onClick={() => onFilterChange("my_games")}
              aria-pressed={filter === "my_games"}
              className={filterButtonClass(filter === "my_games")}
            >
              My Games
            </button>
          </div>
        )}
      </div>

      {totalCount === 0 ? (
        isSessionActive ? (
          <p className="text-xs text-center font-bold text-neutral-600 italic py-2">
            Record your first game above!
          </p>
        ) : (
          <CompletedSessionEmptyState message="No games played in this session." />
        )
      ) : visibleGames.length === 0 ? (
        isSessionActive ? (
          <p className="text-sm font-bold text-neutral-600">You didn&apos;t play in any games this session.</p>
        ) : (
          <CompletedSessionEmptyState message="You didn't play in any games this session." />
        )
      ) : (
        <div className="space-y-2.5" data-testid="open-play-matches-list">
          {visibleGames.map(renderGame)}
        </div>
      )}
    </section>
  );
}
