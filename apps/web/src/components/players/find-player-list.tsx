"use client";

import { useState, useMemo, useEffect } from "react";
import Link from "next/link";
import { formatDupr } from "@/lib/domain/rating-display";
import { EmptyState, SearchBar } from "@/components/ui";
import { RellyMascot } from "@/components/ui/relly-mascot";
import { FIND_PLAYER_RATING_THRESHOLDS, type FindPlayerSummary } from "@/lib/players/find-player-summary";
import { FilterIcon, ChevronRightIcon } from "@/components/ui/icons";

interface FindPlayerListProps {
  readonly players: readonly FindPlayerSummary[];
  readonly currentAccountId?: string | null;
  readonly initialQuery?: string;
}

export function FindPlayerList({
  players,
  currentAccountId,
  initialQuery = "",
}: FindPlayerListProps) {
  const [searchQuery, setSearchQuery] = useState(initialQuery);
  const [isFilterOpen, setIsFilterOpen] = useState(false);
  const [genderFilter, setGenderFilter] = useState<"all" | "male" | "female">("all");
  const [minRatingFilter, setMinRatingFilter] = useState<string>("all");

  useEffect(() => {
    if (typeof window === "undefined") return;
    const url = new URL(window.location.href);
    if (searchQuery.trim()) {
      url.searchParams.set("q", searchQuery.trim());
    } else {
      url.searchParams.delete("q");
    }
    window.history.replaceState(null, "", url.toString());
  }, [searchQuery]);

  const activeFilterCount =
    (genderFilter !== "all" ? 1 : 0) + (minRatingFilter !== "all" ? 1 : 0);
  const hasActiveFilters = activeFilterCount > 0;

  const resetFilters = () => {
    setGenderFilter("all");
    setMinRatingFilter("all");
  };

  const filteredPlayers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase().replace(/^@/, "");
    return players.filter((player) => {
      if (q) {
        const nameMatch = player.name.toLowerCase().includes(q);
        const usernameMatch = player.username.toLowerCase().includes(q);
        if (!nameMatch && !usernameMatch) return false;
      }

      if (genderFilter !== "all" && player.gender !== genderFilter) {
        return false;
      }

      if (minRatingFilter !== "all") {
        const min = Number(minRatingFilter);
        if (player.ratingBand < min) return false;
      }

      return true;
    });
  }, [players, searchQuery, genderFilter, minRatingFilter]);

  if (players.length === 0) {
    return (
      <EmptyState
        icon={<RellyMascot pose="confused" size="md" />}
        description="No players match that search."
      />
    );
  }

  return (
    <div className="space-y-3 sm:space-y-3.5">
      {/* Modernized Search Bar with Filter Button */}
      <div className="flex items-center gap-2">
        <SearchBar
          id="player-search"
          name="q"
          size="lg"
          containerClassName="min-w-0 flex-1"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          onClear={() => setSearchQuery("")}
          placeholder="Search name or username"
          aria-label="Search players by name or username"
        />

        {/* Compact Filter icon button */}
        <button
          type="button"
          data-testid="find-players-filter-btn"
          onClick={() => setIsFilterOpen((prev) => !prev)}
          aria-expanded={isFilterOpen}
          aria-label="Filter players"
          title="Filter players by rating and gender"
          className={`relative flex h-11 w-11 sm:h-12 sm:w-12 shrink-0 items-center justify-center rounded-xl border-2 border-black shadow-[3px_3px_0px_0px_#000] transition-transform active:translate-x-0.5 active:translate-y-0.5 cursor-pointer ${
            hasActiveFilters || isFilterOpen
              ? "bg-accent text-black"
              : "bg-white text-black hover:bg-neutral-50"
          }`}
        >
          <FilterIcon className="h-5 w-5" />
          {hasActiveFilters && (
            <span
              data-testid="active-filter-indicator"
              className="absolute -top-1 -right-1 flex h-4 w-4 items-center justify-center rounded-full border border-black bg-black text-[10px] font-black text-accent"
            >
              {activeFilterCount}
            </span>
          )}
        </button>
      </div>

      {/* Expandable Filter Panel */}
      {isFilterOpen && (
        <section
          data-testid="find-players-filter-panel"
          className="filter-panel-pop rounded-2xl border-2 border-black bg-surface p-3.5 sm:p-4 space-y-3"
        >
          <div className="flex items-center justify-between gap-2 border-b border-black/10 pb-2">
            <span className="text-xs font-black uppercase tracking-wider text-black">
              Filters
            </span>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="text-xs font-bold text-neutral-600 hover:text-black underline cursor-pointer"
              >
                Reset all
              </button>
            )}
          </div>

          {/* Gender Filter */}
          <div className="space-y-1.5">
            <span className="block text-xs font-bold text-neutral-600">Gender</span>
            <div className="flex flex-wrap items-center gap-1.5">
              {(["all", "male", "female"] as const).map((g) => (
                <button
                  key={g}
                  type="button"
                  onClick={() => setGenderFilter(g)}
                  className={`px-3 py-1 rounded-lg text-xs font-bold border-2 transition-[transform,background-color,box-shadow,border-color,color,opacity] cursor-pointer ${
                    genderFilter === g
                      ? "bg-black text-accent border-black shadow-[1.5px_1.5px_0px_0px_#000]"
                      : "bg-white text-black border-black/30 hover:border-black"
                  }`}
                >
                  {g === "all" ? "All" : g === "male" ? "Male" : "Female"}
                </button>
              ))}
            </div>
          </div>

          {/* Rating Filter */}
          <div className="space-y-1.5">
            <span className="block text-xs font-bold text-neutral-600">Minimum Rating (DUPR)</span>
            <div className="flex flex-wrap items-center gap-1.5">
              {[
                { key: "all", label: "All" },
                ...FIND_PLAYER_RATING_THRESHOLDS.map((threshold) => ({
                  key: threshold.toFixed(1),
                  label: `${threshold.toFixed(1)}+`,
                })),
              ].map((r) => (
                <button
                  key={r.key}
                  type="button"
                  onClick={() => setMinRatingFilter(r.key)}
                  className={`px-3 py-1 rounded-lg text-xs font-bold border-2 transition-[transform,background-color,box-shadow,border-color,color,opacity] cursor-pointer ${
                    minRatingFilter === r.key
                      ? "bg-black text-accent border-black shadow-[1.5px_1.5px_0px_0px_#000]"
                      : "bg-white text-black border-black/30 hover:border-black"
                  }`}
                >
                  {r.label}
                </button>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* Players List or Empty State */}
      {filteredPlayers.length === 0 ? (
        <div className="rounded-2xl border-2 border-black bg-surface p-8 text-center space-y-3">
          <RellyMascot pose="confused" size="md" className="mx-auto" />
          <p className="font-display text-base sm:text-lg font-black uppercase text-black">
            No players match that search
          </p>
          <p className="text-xs sm:text-sm font-medium text-neutral-600 max-w-sm mx-auto">
            Try adjusting your search or clearing filters.
          </p>
          {(searchQuery || hasActiveFilters) && (
            <button
              type="button"
              onClick={() => {
                setSearchQuery("");
                resetFilters();
              }}
              className="mt-2 inline-flex items-center rounded-xl border-2 border-black bg-accent px-4 py-2 text-xs sm:text-sm font-bold text-black shadow-[2px_2px_0px_0px_#000] hover:bg-accent-hover active:translate-x-0.5 active:translate-y-0.5 cursor-pointer"
            >
              Clear Search & Filters
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 sm:gap-3.5">
          {filteredPlayers.map((player) => {
            const isSelf = Boolean(currentAccountId && currentAccountId === player.id);
            const formattedRating = player.rating === null ? null : formatDupr(player.rating);
            const genderLabel = player.gender === "male" ? "Male" : player.gender === "female" ? "Female" : null;

            return (
              <Link
                key={player.id}
                href={`/players/${encodeURIComponent(player.username)}`}
                data-testid={`player-card-${player.username}`}
                className="group flex items-center justify-between gap-3 rounded-2xl border-2 border-black bg-surface p-4 sm:p-5 shadow-[3px_3px_0px_0px_#000] hover:bg-amber-100 hover:translate-x-[-1px] hover:translate-y-[-1px] hover:shadow-[4px_4px_0px_0px_#000] active:translate-x-0.5 active:translate-y-0.5 active:shadow-[1px_1px_0px_0px_#000] transition-[transform,background-color,box-shadow,border-color,color,opacity] cursor-pointer"
              >
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h2 className="font-display text-lg sm:text-xl font-black text-black leading-snug break-words">
                      {player.name}
                    </h2>
                    {isSelf && (
                      <span className="rounded-md border-2 border-black bg-warning px-1.5 py-0.5 text-xs font-bold whitespace-nowrap">
                        You
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap text-xs font-bold text-neutral-600">
                    <span className="text-black font-extrabold break-all">@{player.username}</span>
                    {/* The server sends gender and rating only when the viewer may see them. */}
                    {genderLabel && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>{genderLabel}</span>
                      </>
                    )}
                    {formattedRating !== null && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="text-neutral-700">
                          Rating: <span className="font-black text-black">{formattedRating}</span>
                        </span>
                      </>
                    )}
                  </div>
                </div>

                <div className="flex items-center text-neutral-600 group-hover:text-black group-hover:translate-x-0.5 transition-[transform,background-color,box-shadow,border-color,color,opacity] shrink-0 ml-1">
                  <ChevronRightIcon className="w-5 h-5 stroke-[2.5]" />
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
