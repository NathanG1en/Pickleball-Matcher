"use client";

import React, { useState } from "react";
import { useSearchParams } from "next/navigation";
import { ChallengeCard, type ChallengeCardProps } from "@/components/training/challenge-card";
import { SearchIcon, XIcon } from "@/components/ui/icons";

export interface DrillLibraryCategory {
  readonly key: string;
  readonly label: string;
}

export type DrillLibraryItem = Omit<ChallengeCardProps, "activeCategory" | "onCategorySelect">;

export interface DrillLibraryProps {
  /** Filter pills, starting with the "all" option. */
  readonly categories: readonly DrillLibraryCategory[];
  readonly items: readonly DrillLibraryItem[];
  /** Label used in the empty state, e.g. "this week's plan" or "the drill library". */
  readonly scopeLabel: string;
}

const FORMAT_OPTIONS = [
  { key: "all", label: "All Formats" },
  { key: "individual", label: "Solo" },
  { key: "partner", label: "Partner" },
  { key: "group", label: "Group" },
] as const;

/**
 * Drill cards with live search and category/format filters applied in the browser.
 * Filter state lives in URL params (?q=, ?category=, ?format=) updated via history.replaceState,
 * so filtering never re-renders the page on the server and open loggers keep their state.
 */
export function DrillLibrary({ categories, items, scopeLabel }: DrillLibraryProps) {
  const searchParams = useSearchParams();
  const [activeCategoryState, setActiveCategoryState] = useState<string | null>(null);
  const [activeFormatState, setActiveFormatState] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState(searchParams.get("q") ?? "");

  const activeCategory = activeCategoryState ?? (searchParams.get("category") ?? "all");
  const activeFormat = activeFormatState ?? (searchParams.get("format") ?? "all");

  const updateUrlParams = (updates: { category?: string; format?: string; q?: string }) => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search || searchParams.toString());

    if (updates.category !== undefined) {
      if (updates.category === "all") params.delete("category");
      else params.set("category", updates.category);
    }

    if (updates.format !== undefined) {
      if (updates.format === "all") params.delete("format");
      else params.set("format", updates.format);
    }

    if (updates.q !== undefined) {
      if (!updates.q.trim()) params.delete("q");
      else params.set("q", updates.q.trim());
    }

    const query = params.toString();
    window.history.replaceState(null, "", query ? `?${query}` : window.location.pathname);
  };

  const selectCategory = (key: string) => {
    setActiveCategoryState(key);
    updateUrlParams({ category: key });
  };

  const toggleCategory = (key: string) => selectCategory(activeCategory === key ? "all" : key);

  const selectFormat = (key: string) => {
    setActiveFormatState(key);
    updateUrlParams({ format: key });
  };

  const handleSearchChange = (query: string) => {
    setSearchQuery(query);
    updateUrlParams({ q: query });
  };

  const clearAllFilters = () => {
    setSearchQuery("");
    setActiveCategoryState("all");
    setActiveFormatState("all");
    updateUrlParams({ category: "all", format: "all", q: "" });
  };

  const hasActiveFilters =
    activeCategory !== "all" || activeFormat !== "all" || Boolean(searchQuery.trim());

  const matchesCategory = (item: DrillLibraryItem) =>
    activeCategory === "all" || item.challenge.skillCategory === activeCategory;

  const matchesFormat = (item: DrillLibraryItem) =>
    activeFormat === "all" || item.challenge.participantFormat === activeFormat;

  const matchesQuery = (item: DrillLibraryItem) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.trim().toLowerCase();
    const title = item.challenge.title.toLowerCase();
    const desc = item.challenge.description.toLowerCase();
    const instructions = (item.challenge.instructions ?? "").toLowerCase();
    const cat = (item.challenge.skillCategory ?? "").toLowerCase();
    const format = (item.challenge.participantFormat ?? "").toLowerCase();
    return (
      title.includes(q) ||
      desc.includes(q) ||
      instructions.includes(q) ||
      cat.includes(q) ||
      (format === "individual" && "solo".includes(q)) ||
      format.includes(q)
    );
  };

  const isVisible = (item: DrillLibraryItem) =>
    matchesCategory(item) && matchesFormat(item) && matchesQuery(item);

  const visibleCount = items.filter(isVisible).length;
  const activeLabel = categories.find((c) => c.key === activeCategory)?.label ?? activeCategory;

  return (
    <div className="space-y-4">
      {/* Search Bar & Filter Controls */}
      {items.length > 0 && (
        <div className="space-y-3">
          {/* Live Search Input */}
          <div className="relative">
            <span className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-neutral-500">
              <SearchIcon className="w-4 h-4" />
            </span>
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => handleSearchChange(e.target.value)}
              placeholder="Search drills by name or skill..."
              aria-label="Search drills"
              data-testid="drill-search-input"
              className="w-full pl-10 pr-9 py-2.5 bg-white border-2 border-black rounded-xl text-sm font-bold text-black placeholder-neutral-400 shadow-[2px_2px_0px_0px_#000] focus:outline-none focus:shadow-[4px_4px_0px_0px_#000] transition-shadow"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => handleSearchChange("")}
                aria-label="Clear drill search"
                data-testid="clear-drill-search"
                className="absolute inset-y-0 right-0 pr-3 flex items-center text-neutral-400 hover:text-black cursor-pointer"
              >
                <XIcon className="w-4 h-4" />
              </button>
            )}
          </div>

          {/* Filter Controls Row */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            {/* Category Filter Pills */}
            {categories.length > 1 && (
              <div
                data-testid="drill-filters"
                role="group"
                aria-label="Filter drills by category"
                className="flex flex-wrap items-center gap-1.5 sm:gap-2"
              >
                {categories.map((cat) => {
                  const isActive = activeCategory === cat.key;
                  return (
                    <button
                      key={cat.key}
                      type="button"
                      aria-pressed={isActive}
                      data-active={isActive ? "true" : "false"}
                      onClick={() => selectCategory(cat.key)}
                      className={`px-3 py-1.5 rounded-xl min-h-[38px] flex items-center justify-center text-sm font-bold transition-all border-2 select-none cursor-pointer touch-manipulation active:translate-x-[1px] active:translate-y-[1px] ${
                        isActive
                          ? "bg-black text-[#ccff00] border-black shadow-[2px_2px_0px_0px_#000]"
                          : "bg-white hover:bg-neutral-100 text-neutral-800 border-black shadow-[2px_2px_0px_0px_#000]"
                      }`}
                    >
                      {cat.label}
                    </button>
                  );
                })}
              </div>
            )}

            {/* Format Filter Pills */}
            <div
              data-testid="drill-format-filters"
              role="group"
              aria-label="Filter drills by format"
              className="flex flex-wrap items-center gap-1.5"
            >
              {FORMAT_OPTIONS.map((fmt) => {
                const isActive = activeFormat === fmt.key;
                return (
                  <button
                    key={fmt.key}
                    type="button"
                    aria-pressed={isActive}
                    data-active={isActive ? "true" : "false"}
                    onClick={() => selectFormat(fmt.key)}
                    className={`px-2.5 py-1 rounded-xl text-xs sm:text-xs font-bold transition-all border-2 select-none cursor-pointer touch-manipulation active:translate-x-[1px] active:translate-y-[1px] ${
                      isActive
                        ? "bg-black text-[#ccff00] border-black shadow-[1.5px_1.5px_0px_0px_#000]"
                        : "bg-[#FFFDF7] hover:bg-neutral-100 text-neutral-700 border-black/30 hover:border-black"
                    }`}
                  >
                    {fmt.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Active Results Count & Clear Action */}
          <div className="flex items-center justify-between text-xs font-bold text-neutral-600 px-0.5">
            <span>
              Showing <strong className="text-black font-black">{visibleCount}</strong> of{" "}
              <strong className="text-black font-black">{items.length}</strong> drills
            </span>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={clearAllFilters}
                data-testid="clear-all-drill-filters"
                className="text-xs font-bold text-neutral-600 hover:text-black underline cursor-pointer"
              >
                Clear all filters
              </button>
            )}
          </div>
        </div>
      )}

      {/* Challenge Cards Grid */}
      {items.length > 0 && (
        <section
          id="drill-library"
          aria-live="polite"
          className={`grid sm:grid-cols-2 gap-4 sm:gap-5 scroll-mt-6 ${visibleCount === 0 ? "hidden" : ""}`}
        >
          {items.map((item) => (
            <div key={item.challenge.id} hidden={!isVisible(item)} className="min-w-0 [&>*]:h-full">
              <ChallengeCard {...item} activeCategory={activeCategory} onCategorySelect={toggleCategory} />
            </div>
          ))}
        </section>
      )}

      {/* Empty State */}
      {items.length > 0 && visibleCount === 0 && (
        <div className="bg-[#FFFDF7] border-2 border-black rounded-2xl p-6 text-center text-sm font-bold text-neutral-600 shadow-[2px_2px_0px_0px_#000]">
          {searchQuery.trim() ? (
            <p>No drills matching &ldquo;{searchQuery}&rdquo; in {scopeLabel}.</p>
          ) : (
            <p>No {activeLabel} drills in {scopeLabel}.</p>
          )}
          <div className="mt-3">
            <button
              type="button"
              onClick={clearAllFilters}
              className="inline-block px-3.5 py-1.5 rounded-xl bg-black text-[#ccff00] text-sm font-bold cursor-pointer"
            >
              {categories[0]?.label ?? "Show all"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
