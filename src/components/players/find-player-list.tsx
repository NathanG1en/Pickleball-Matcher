"use client";

import { useState, useMemo, useEffect } from "react";
import Link from "next/link";
import type { PlayerAccountRecord } from "@/lib/domain/types";
import { formatDupr, eloToDupr } from "@/lib/domain/rating-display";
import { EmptyState } from "@/components/ui";
import { parseProfileVisibilitySettings } from "@/lib/privacy/profile-visibility";
import { SearchIcon, XIcon, FilterIcon, ChevronRightIcon } from "@/components/ui/icons";

interface FindPlayerListProps {
  readonly players: readonly PlayerAccountRecord[];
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
        const currentRating = player.rating ?? player.initialRating;
        const dupr = eloToDupr(currentRating);
        if (dupr < min) return false;
      }

      return true;
    });
  }, [players, searchQuery, genderFilter, minRatingFilter]);

  if (players.length === 0) {
    return <EmptyState description="No players match that search." />;
  }

  return (
    <div className="space-y-3 sm:space-y-3.5">
      {/* Modernized Search Bar with Filter Button */}
      <div className="flex items-center gap-2">
        <div className="relative min-w-0 flex-1">
          <span className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5 text-neutral-500">
            <SearchIcon className="h-5 w-5" />
          </span>
          <input
            id="player-search"
            name="q"
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by name or @username"
            aria-label="Search players by name or @username"
            className="w-full rounded-xl border-2 border-black bg-white pl-10 pr-9 py-2.5 sm:py-3 text-sm sm:text-base font-bold text-black placeholder:text-neutral-500 placeholder:font-medium shadow-[3px_3px_0px_0px_#000] focus:outline-none focus:bg-[#FFFDF7] transition-colors"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery("")}
              aria-label="Clear search"
              className="absolute inset-y-0 right-0 flex items-center pr-3 text-neutral-600 hover:text-black cursor-pointer"
            >
              <XIcon className="h-4 w-4" />
            </button>
          )}
        </div>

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
              ? "bg-[#ccff00] text-black"
              : "bg-white text-black hover:bg-neutral-50"
          }`}
        >
          <FilterIcon className="h-5 w-5" />
          {hasActiveFilters && (
            <span
              data-testid="active-filter-indicator"
              className="absolute -top-1 -right-1 flex h-4 w-4 items-center justify-center rounded-full border border-black bg-black text-[10px] font-black text-[#ccff00]"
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
          className="rounded-2xl border-2 border-black bg-[#FFFDF7] p-3.5 sm:p-4 shadow-[3px_3px_0px_0px_#000] space-y-3"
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
                      ? "bg-black text-[#ccff00] border-black shadow-[1.5px_1.5px_0px_0px_#000]"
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
                { key: "3.0", label: "3.0+" },
                { key: "3.5", label: "3.5+" },
                { key: "4.0", label: "4.0+" },
                { key: "4.5", label: "4.5+" },
              ].map((r) => (
                <button
                  key={r.key}
                  type="button"
                  onClick={() => setMinRatingFilter(r.key)}
                  className={`px-3 py-1 rounded-lg text-xs font-bold border-2 transition-[transform,background-color,box-shadow,border-color,color,opacity] cursor-pointer ${
                    minRatingFilter === r.key
                      ? "bg-black text-[#ccff00] border-black shadow-[1.5px_1.5px_0px_0px_#000]"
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
        <div className="rounded-2xl border-2 border-black bg-[#FFFDF7] p-8 text-center space-y-3">
          <p className="font-display text-base sm:text-lg font-black uppercase text-black">
            No players match that search
          </p>
          <p className="text-xs sm:text-sm font-medium text-neutral-600 max-w-sm mx-auto">
            Try adjusting your search terms or clearing your filters to see more players.
          </p>
          {(searchQuery || hasActiveFilters) && (
            <button
              type="button"
              onClick={() => {
                setSearchQuery("");
                resetFilters();
              }}
              className="mt-2 inline-flex items-center rounded-xl border-2 border-black bg-[#ccff00] px-4 py-2 text-xs sm:text-sm font-bold text-black shadow-[2px_2px_0px_0px_#000] hover:bg-[#b8eb00] active:translate-x-0.5 active:translate-y-0.5 cursor-pointer"
            >
              Clear Search & Filters
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 sm:gap-3.5">
          {filteredPlayers.map((player) => {
            const isSelf = Boolean(currentAccountId && currentAccountId === player.id);
            const visibility = parseProfileVisibilitySettings(player.visibilitySettings, player.isPublic ?? true);
            const profileLevel = visibility.profile;
            const currentRating = player.rating ?? player.initialRating;
            const formattedRating = formatDupr(currentRating);
            const genderLabel = player.gender === "male" ? "Male" : player.gender === "female" ? "Female" : null;

            return (
              <Link
                key={player.id}
                href={`/players/${encodeURIComponent(player.username)}`}
                data-testid={`player-card-${player.username}`}
                className="group flex items-center justify-between gap-3 rounded-2xl border-2 border-black bg-[#FFFDF7] p-4 sm:p-5 shadow-[3px_3px_0px_0px_#000] hover:bg-[#fff9e6] hover:translate-x-[-1px] hover:translate-y-[-1px] hover:shadow-[4px_4px_0px_0px_#000] active:translate-x-0.5 active:translate-y-0.5 active:shadow-[1px_1px_0px_0px_#000] transition-[transform,background-color,box-shadow,border-color,color,opacity] cursor-pointer"
              >
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h2 className="font-display text-lg sm:text-xl font-black text-black leading-snug break-words">
                      {player.name}
                    </h2>
                    {isSelf && (
                      <span className="rounded-md border-2 border-black bg-[#fde047] px-1.5 py-0.5 text-xs font-bold whitespace-nowrap">
                        You
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap text-xs font-bold text-neutral-600">
                    <span className="text-black font-extrabold break-all">@{player.username}</span>
                    {/* For private players, hide gender and rating from other viewers */}
                    {(isSelf || profileLevel !== "only_you") && (
                      <>
                        {genderLabel && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>{genderLabel}</span>
                          </>
                        )}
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
