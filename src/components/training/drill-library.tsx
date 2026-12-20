"use client";

import React, { useState } from "react";
import { useSearchParams } from "next/navigation";
import { ChallengeCard, type ChallengeCardProps } from "@/components/training/challenge-card";
import { DrillPreviewDrawer, type DrawerDrillEntry } from "@/components/training/drill-preview-drawer";
import { FilterIcon, SearchIcon, XIcon } from "@/components/ui/icons";
import {
  SKILL_LEVEL_OPTIONS,
  drillSkillLevelSearchText,
  matchesDrillSkillLevel,
} from "@/lib/domain/drill-skill-levels";

export interface DrillLibraryCategory {
  readonly key: string;
  readonly label: string;
}

export type DrillLibraryItem = Omit<ChallengeCardProps, "activeCategory" | "onCategorySelect" | "onOpenPopout">;

export interface DrillLibraryProps {
  /** Filter pills, starting with the "all" option. */
  readonly categories: readonly DrillLibraryCategory[];
  readonly items: readonly DrillLibraryItem[];
  /** Label used in the empty state, e.g. "this week's plan" or "the drill library". */
  readonly scopeLabel: string;
  /** Whether the collapsible filter panel starts open. */
  readonly initialOpenFilters?: boolean;
}

const FORMAT_OPTIONS = [
  { key: "all", label: "All Formats" },
  { key: "individual", label: "Solo" },
  { key: "partner", label: "Partner" },
  { key: "group", label: "Group" },
] as const;

/**
 * Drill cards with live search and collapsible category/level/format filters applied in the browser.
 * Filter state lives in URL params (?q=, ?category=, ?level=, ?format=) updated via history.replaceState,
 * so filtering never re-renders the page on the server and open loggers keep their state.
 */
export function DrillLibrary({
  categories,
  items,
  scopeLabel,
  initialOpenFilters = false,
}: DrillLibraryProps) {
  const searchParams = useSearchParams();
  const initialCategory = searchParams.get("category");
  const initialLevel = searchParams.get("level");
  const initialFormat = searchParams.get("format");
  const [popoutChallengeId, setPopoutChallengeId] = useState<string | null>(null);

  const [activeCategoryState, setActiveCategoryState] = useState<string | null>(null);
  const [activeLevelState, setActiveLevelState] = useState<string | null>(null);
  const [activeFormatState, setActiveFormatState] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState(searchParams.get("q") ?? "");
  const [isFilterOpen, setIsFilterOpen] = useState(
    () =>
      initialOpenFilters ||
      (Boolean(initialCategory) && initialCategory !== "all") ||
      (Boolean(initialLevel) && initialLevel !== "all") ||
      (Boolean(initialFormat) && initialFormat !== "all")
  );

  const activeCategory = activeCategoryState ?? (initialCategory ?? "all");
  const activeLevel = activeLevelState ?? (initialLevel ?? "all");
  const activeFormat = activeFormatState ?? (initialFormat ?? "all");

  const activeFilterCount =
    (activeCategory !== "all" ? 1 : 0) +
    (activeLevel !== "all" ? 1 : 0) +
    (activeFormat !== "all" ? 1 : 0);
  const hasActiveFilters = activeFilterCount > 0 || Boolean(searchQuery.trim());

  const updateUrlParams = (updates: { category?: string; level?: string; format?: string; q?: string }) => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search || searchParams.toString());

    if (updates.category !== undefined) {
      if (updates.category === "all") params.delete("category");
      else params.set("category", updates.category);
    }

    if (updates.level !== undefined) {
      if (updates.level === "all") params.delete("level");
      else params.set("level", updates.level);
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

  const toggleCategory = (key: string) => {
    setIsFilterOpen(true);
    selectCategory(activeCategory === key ? "all" : key);
  };

  const selectLevel = (key: string) => {
    setActiveLevelState(key);
    updateUrlParams({ level: key });
  };

  const selectFormat = (key: string) => {
    setActiveFormatState(key);
    updateUrlParams({ format: key });
  };

  const handleSearchChange = (query: string) => {
    setSearchQuery(query);
    updateUrlParams({ q: query });
  };

  const resetFilters = () => {
    setActiveCategoryState("all");
    setActiveLevelState("all");
    setActiveFormatState("all");
    updateUrlParams({ category: "all", level: "all", format: "all" });
  };

  const clearAllFilters = () => {
    setSearchQuery("");
    setActiveCategoryState("all");
    setActiveLevelState("all");
    setActiveFormatState("all");
    updateUrlParams({ category: "all", level: "all", format: "all", q: "" });
  };

  const matchesCategory = (item: DrillLibraryItem) =>
    activeCategory === "all" || item.challenge.skillCategory === activeCategory;

  const matchesLevel = (item: DrillLibraryItem) =>
    matchesDrillSkillLevel(item.challenge.skillLevels, activeLevel);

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
    const levelText = drillSkillLevelSearchText(item.challenge.skillLevels);
    return (
      title.includes(q) ||
      desc.includes(q) ||
      instructions.includes(q) ||
      cat.includes(q) ||
      levelText.includes(q) ||
      (format === "individual" && "solo".includes(q)) ||
      format.includes(q)
    );
  };

  const isVisible = (item: DrillLibraryItem) =>
    matchesCategory(item) && matchesLevel(item) && matchesFormat(item) && matchesQuery(item);

  const visibleCount = items.filter(isVisible).length;
  const activeLabel = categories.find((c) => c.key === activeCategory)?.label ?? activeCategory;
  const activeLevelLabel = SKILL_LEVEL_OPTIONS.find((l) => l.key === activeLevel)?.label ?? activeLevel;

  return (
    <div className="space-y-4">
      {/* Search Bar & Filter Controls */}
      {items.length > 0 && (
        <div className="space-y-3">
          {/* Live Search Input with Filter Button */}
          <div className="flex items-center gap-2">
            <div className="relative min-w-0 flex-1">
              <span className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5 text-neutral-500">
                <SearchIcon className="h-4 w-4" />
              </span>
              <input
                id="drill-search"
                name="q"
                type="search"
                value={searchQuery}
                onChange={(e) => handleSearchChange(e.target.value)}
                placeholder="Search drills by name, skill, or level..."
                aria-label="Search drills"
                data-testid="drill-search-input"
                className="w-full pl-10 pr-9 py-2.5 bg-white border-2 border-black rounded-xl text-sm font-bold text-black placeholder:text-neutral-500 shadow-[2px_2px_0px_0px_#000] focus:outline-none focus:shadow-[4px_4px_0px_0px_#000] transition-shadow"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => handleSearchChange("")}
                  aria-label="Clear drill search"
                  data-testid="clear-drill-search"
                  className="absolute inset-y-0 right-0 pr-3 flex items-center text-neutral-600 hover:text-black cursor-pointer"
                >
                  <XIcon className="h-4 w-4" />
                </button>
              )}
            </div>

            {/* Compact Filter icon button */}
            <button
              type="button"
              data-testid="drill-filter-btn"
              onClick={() => setIsFilterOpen((prev) => !prev)}
              aria-expanded={isFilterOpen}
              aria-label="Filter drills"
              title="Filter drills by category, skill level, and format"
              className={`relative flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border-2 border-black shadow-[2px_2px_0px_0px_#000] transition-transform active:translate-x-0.5 active:translate-y-0.5 cursor-pointer ${
                activeFilterCount > 0 || isFilterOpen
                  ? "bg-[#ccff00] text-black"
                  : "bg-white text-black hover:bg-neutral-50"
              }`}
            >
              <FilterIcon className="h-4 w-4" />
              {activeFilterCount > 0 && (
                <span
                  data-testid="active-filter-indicator"
                  className="absolute -top-1 -right-1 flex h-4 w-4 items-center justify-center rounded-full border border-black bg-black text-[10px] font-black text-[#ccff00]"
                >
                  {activeFilterCount}
                </span>
              )}
            </button>
          </div>

          {/* Expandable Collapsible Filter Section */}
          {isFilterOpen && (
            <section
              data-testid="drill-filter-panel"
              className="rounded-2xl border-2 border-black bg-[#FFFDF7] p-3.5 sm:p-4 shadow-[2px_2px_0px_0px_#000] space-y-3.5"
            >
              <div className="flex items-center justify-between gap-2 border-b border-black/10 pb-2">
                <span className="text-xs font-black uppercase tracking-wider text-black">
                  Filters
                </span>
                {activeFilterCount > 0 && (
                  <button
                    type="button"
                    onClick={resetFilters}
                    data-testid="reset-drill-filters"
                    className="text-xs font-bold text-neutral-600 hover:text-black underline cursor-pointer"
                  >
                    Reset filters
                  </button>
                )}
              </div>

              {/* Skill Category Filter */}
              {categories.length > 1 && (
                <div className="space-y-1.5">
                  <span className="block text-xs font-bold text-neutral-600">Skill Category</span>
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
                          className={`px-3 py-1.5 rounded-xl min-h-[36px] flex items-center justify-center text-xs sm:text-sm font-bold transition-[transform,background-color,box-shadow,border-color,color,opacity] border-2 select-none cursor-pointer touch-manipulation active:translate-x-[1px] active:translate-y-[1px] ${
                            isActive
                              ? "bg-black text-[#ccff00] border-black shadow-[1.5px_1.5px_0px_0px_#000]"
                              : "bg-white hover:bg-neutral-100 text-neutral-800 border-black shadow-[1.5px_1.5px_0px_0px_#000]"
                          }`}
                        >
                          {cat.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Skill Level Filter */}
              <div className="space-y-1.5">
                <span className="block text-xs font-bold text-neutral-600">Skill Level</span>
                <div
                  data-testid="drill-level-filters"
                  role="group"
                  aria-label="Filter drills by skill level"
                  className="flex flex-wrap items-center gap-1.5"
                >
                  {SKILL_LEVEL_OPTIONS.map((lvl) => {
                    const isActive = activeLevel === lvl.key;
                    return (
                      <button
                        key={lvl.key}
                        type="button"
                        aria-pressed={isActive}
                        data-active={isActive ? "true" : "false"}
                        onClick={() => selectLevel(lvl.key)}
                        className={`px-2.5 py-1 rounded-xl text-xs font-bold transition-[transform,background-color,box-shadow,border-color,color,opacity] border-2 select-none cursor-pointer touch-manipulation active:translate-x-[1px] active:translate-y-[1px] ${
                          isActive
                            ? "bg-black text-[#ccff00] border-black shadow-[1.5px_1.5px_0px_0px_#000]"
                            : "bg-[#FFFDF7] hover:bg-neutral-100 text-neutral-700 border-black/30 hover:border-black"
                        }`}
                      >
                        {lvl.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Participant Format Filter */}
              <div className="space-y-1.5">
                <span className="block text-xs font-bold text-neutral-600">Format</span>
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
                        className={`px-2.5 py-1 rounded-xl text-xs font-bold transition-[transform,background-color,box-shadow,border-color,color,opacity] border-2 select-none cursor-pointer touch-manipulation active:translate-x-[1px] active:translate-y-[1px] ${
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
            </section>
          )}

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
                Clear all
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
              <ChallengeCard
                {...item}
                activeCategory={activeCategory}
                onCategorySelect={toggleCategory}
                onOpenPopout={() => setPopoutChallengeId(item.challenge.id)}
              />
            </div>
          ))}
        </section>
      )}

      {/* Empty State */}
      {items.length > 0 && visibleCount === 0 && (
        <div className="bg-[#FFFDF7] border-2 border-black rounded-2xl p-6 text-center text-sm font-bold text-neutral-600 shadow-[2px_2px_0px_0px_#000]">
          {searchQuery.trim() ? (
            <p>No drills matching &ldquo;{searchQuery}&rdquo; in {scopeLabel}.</p>
          ) : activeCategory !== "all" ? (
            <p>No {activeLabel} drills in {scopeLabel}.</p>
          ) : activeLevel !== "all" ? (
            <p>No {activeLevelLabel} drills in {scopeLabel}.</p>
          ) : (
            <p>No matching drills in {scopeLabel}.</p>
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

      {/* Card Pop-Out Drawer */}
      {(() => {
        const visibleItems = items.filter(isVisible);
        if (visibleItems.length === 0) return null;

        const popoutIdx = popoutChallengeId
          ? visibleItems.findIndex((i) => i.challenge.id === popoutChallengeId)
          : -1;
        const isDrawerOpen = popoutChallengeId !== null && popoutIdx !== -1;

        const drawerDrills: DrawerDrillEntry[] = visibleItems.map((i) => ({
          challenge: i.challenge,
          targetBenchmark: i.targetBenchmark ?? null,
          customGoalDescription: i.customGoalDescription ?? null,
          planItemId: i.planItemId ?? null,
        }));

        const pBests: Record<string, number> = {};
        const rResults: Record<string, NonNullable<DrillLibraryItem["recentResults"]>> = {};
        const lResults: Record<string, NonNullable<DrillLibraryItem["lastResult"]>> = {};
        for (const i of visibleItems) {
          if (i.personalBest != null) pBests[i.challenge.id] = i.personalBest;
          if (i.recentResults && i.recentResults.length > 0) rResults[i.challenge.id] = i.recentResults;
          if (i.lastResult) lResults[i.challenge.id] = i.lastResult;
        }
        const firstItem = visibleItems[0];

        return (
          <DrillPreviewDrawer
            isOpen={isDrawerOpen}
            onClose={() => setPopoutChallengeId(null)}
            drills={drawerDrills}
            activeIndex={popoutIdx >= 0 ? popoutIdx : 0}
            onSelectIndex={(idx) => {
              const next = visibleItems[idx];
              if (next) setPopoutChallengeId(next.challenge.id);
            }}
            groupId={firstItem?.groupId ?? null}
            currentUserId={firstItem?.currentUserId ?? null}
            personalBests={pBests}
            recentResultsByChallenge={rResults}
            lastResults={lResults}
            rosterPlayers={firstItem?.rosterPlayers ?? []}
          />
        );
      })()}
    </div>
  );
}
