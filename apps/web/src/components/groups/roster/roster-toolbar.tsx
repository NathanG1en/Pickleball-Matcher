"use client";

import { CustomDropdown, SearchBar } from "@/components/ui";
import { ROSTER_SORT_OPTIONS, type RosterSortOption } from "@/lib/players/roster-helpers";
import type { RosterFilterType, RosterView } from "./use-roster-view";

/** Search, filter and sort for the roster, and how many players they leave showing. */
export function RosterToolbar({ view, playerCount }: { view: RosterView; playerCount: number }) {
  return (
    <div className="space-y-2 pt-1">
      <div className="flex flex-col lg:flex-row lg:items-center gap-2">
        <SearchBar
          id="roster-search-input"
          size="sm"
          containerClassName="flex-1 min-w-0"
          value={view.searchQuery}
          onChange={(e) => view.setSearchQuery(e.target.value)}
          onClear={() => view.setSearchQuery("")}
          placeholder="Search name or username"
          aria-label="Search roster"
          data-testid="roster-search-input"
        />

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div className="flex items-center gap-1.5">
            <label htmlFor="roster-filter" className="sr-only sm:not-sr-only text-xs font-bold text-neutral-800 shrink-0">
              Filter:
            </label>
            <CustomDropdown
              id="roster-filter"
              ariaLabel="Filter roster"
              dataTestId="roster-filter-select"
              value={view.filterType}
              onChange={(val) => view.setFilterType(val as RosterFilterType)}
              options={view.filterOptions}
              sizeVariant="xs"
            />
          </div>

          <div className="flex items-center gap-1.5">
            <label htmlFor="roster-sort" className="sr-only sm:not-sr-only text-xs font-bold text-neutral-800 shrink-0">
              Sort:
            </label>
            <CustomDropdown
              id="roster-sort"
              ariaLabel="Sort roster"
              dataTestId="roster-sort-select"
              value={view.sortOption}
              onChange={(val) => view.setSortOption(val as RosterSortOption)}
              options={ROSTER_SORT_OPTIONS}
              sizeVariant="xs"
              align="right"
            />
          </div>
        </div>
      </div>

      {view.isNarrowed && (
        <div className="flex items-center justify-between text-xs font-bold text-neutral-700 px-1 pt-0.5">
          <span>
            Showing {view.filteredAndSortedPlayers.length} of {playerCount} players
          </span>
          <button
            type="button"
            onClick={view.resetFilters}
            className="font-bold text-neutral-900 underline hover:text-black cursor-pointer"
          >
            Reset
          </button>
        </div>
      )}
    </div>
  );
}
