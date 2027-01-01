"use client";
import { SelectablePlayerCard } from "@/components/players/selectable-player-card";

import type { StayTogetherPair } from "@/lib/matchmaking/types";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { getCourtRebalanceChoices, type CourtChoice } from "@/lib/matchmaking/court-rebalance";
import { CourtPresetCard } from "@/components/rounds/court-adjustment-modal";
import { CourtCountStepper, CourtSizeRows } from "@/components/sessions/session-summary-parts";
import { SetupCourtIllustration } from "@/components/attendance/setup-court-illustration";
import {
  AddPlayerSheet,
  type AddGuestInput,
  type AddPlayerResult,
} from "@/components/players/add-player-sheet";
import { Button } from "@/components/ui/button";
import { SearchBar } from "@/components/ui/search-bar";
import { PinIcon, UserPlusIcon } from "@/components/ui/icons";
import type { SearchPlayerResult } from "@/app/actions/players";
import type { SharedGroupGuestSummary } from "@/lib/domain/types";
import { formatDupr } from "@/lib/domain/rating-display";
import {
  sortPlayersWithPinned,
  togglePinnedPlayer,
  usePinnedPlayerIds,
} from "@/components/players/pinned-players";

export interface AttendancePlayer {
  readonly id: string;
  readonly name: string;
  readonly active: boolean;
  readonly rating: number;
  readonly pinned?: boolean;
}

export interface AttendanceManagerProps {
  readonly groupId: string;
  readonly players: readonly AttendancePlayer[];
  readonly selectedPlayerIds?: readonly string[];
  readonly courtCount?: number;
  readonly maxCourts?: number;
  readonly isEditingSession?: boolean;
  readonly isPending?: boolean;
  readonly submitLabel?: string;
  readonly initialAddGuestOpen?: boolean;
  readonly initialAddPlayerOpen?: boolean;
  readonly onSubmit?: (data: { courtCount: number; courtPlayerCounts: (2 | 3 | 4)[]; selectedPlayerIds: string[]; stayTogetherPairs: readonly StayTogetherPair[] }) => void;
  readonly onAddAccount?: (account: SearchPlayerResult) => Promise<AddPlayerResult>;
  readonly onAddSharedGuest?: (guest: SharedGroupGuestSummary) => Promise<AddPlayerResult>;
  readonly onAddGuest?: (input: AddGuestInput) => Promise<AddPlayerResult>;
}

export function AttendanceManager({
  groupId,
  players,
  selectedPlayerIds: initialSelected = [],
  courtCount: initialCourts,
  maxCourts = 32,
  isEditingSession = false,
  isPending = false,
  submitLabel,
  initialAddGuestOpen = false,
  initialAddPlayerOpen = false,
  onSubmit,
  onAddAccount,
  onAddSharedGuest,
  onAddGuest,
}: AttendanceManagerProps) {
  const pinnedPlayerIds = usePinnedPlayerIds(groupId, players);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedIds, setSelectedIds] = useState<Set<string>>(
    new Set(initialSelected),
  );

  const sortedPlayers = useMemo(
    () => sortPlayersWithPinned(players, pinnedPlayerIds),
    [players, pinnedPlayerIds],
  );

  const displayedPlayers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return sortedPlayers;
    return sortedPlayers.filter((p) => p.name.toLowerCase().includes(q));
  }, [sortedPlayers, searchQuery]);

  const initialSelectedCount = initialSelected.length;
  const initialIdealCourts = Math.min(
    maxCourts,
    Math.max(1, Math.floor(initialSelectedCount / 4) + (initialSelectedCount % 4 >= 2 ? 1 : 0))
  );
  const defaultCourtCount = (() => {
    if (initialCourts !== undefined) {
      if (initialSelectedCount >= initialCourts * 4 + 2) {
        return Math.min(maxCourts, Math.max(initialCourts + 1, initialIdealCourts));
      }
      return Math.min(maxCourts, Math.max(1, initialCourts));
    }
    return initialIdealCourts;
  })();

  const [courts, setCourts] = useState<number>(defaultCourtCount);
  const [courtPlayerCounts, setCourtPlayerCounts] = useState<(2 | 3 | 4)[]>(() => {
    if (initialSelectedCount === 0) {
      return Array.from({ length: defaultCourtCount }, () => 4 as const);
    }
    let remaining = initialSelectedCount;
    return Array.from({ length: defaultCourtCount }, (_, idx) => {
      const courtsLeft = defaultCourtCount - idx - 1;
      const minNeededLater = courtsLeft * 2;
      const maxPossibleLater = courtsLeft * 4;
      const minThis = Math.max(2, remaining - maxPossibleLater);
      const maxThis = Math.min(4, remaining - minNeededLater);
      const size = Math.min(4, Math.max(2, Math.max(minThis, Math.min(4, maxThis)))) as 2 | 3 | 4;
      remaining -= size;
      return size;
    });
  });
  const [isAddSheetOpen, setIsAddSheetOpen] = useState(
    initialAddPlayerOpen || initialAddGuestOpen,
  );
  const [addSheetMode, setAddSheetMode] = useState<"search" | "guest">(
    initialAddGuestOpen ? "guest" : "search",
  );
  const [addSheetInitialSearch, setAddSheetInitialSearch] = useState("");

  const [stayTogetherPairs, setStayTogetherPairs] = useState<readonly StayTogetherPair[]>([]);

  const autoGrowCourtsForCount = (newCount: number) => {
    if (newCount >= courts * 4 + 2 && courts < Math.min(maxCourts, Math.floor(newCount / 2))) {
      const ideal = Math.floor(newCount / 4) + (newCount % 4 >= 2 ? 1 : 0);
      const targetCourts = Math.min(
        Math.min(maxCourts, Math.floor(newCount / 2)),
        Math.max(courts + 1, ideal)
      );
      setCourts(targetCourts);
      setCourtPlayerCounts(() => {
        let remaining = newCount;
        return Array.from({ length: targetCourts }, (_, idx) => {
          const courtsLeft = targetCourts - idx - 1;
          const minNeededLater = courtsLeft * 2;
          const maxPossibleLater = courtsLeft * 4;
          const minThis = Math.max(2, remaining - maxPossibleLater);
          const maxThis = Math.min(4, remaining - minNeededLater);
          const size = Math.min(4, Math.max(2, Math.max(minThis, Math.min(4, maxThis)))) as 2 | 3 | 4;
          remaining -= size;
          return size;
        });
      });
      return true;
    }
    return false;
  };

  const handlePlayerCountChange = (newSelectedIds: Set<string>) => {
    const newCount = newSelectedIds.size;
    setSelectedIds(newSelectedIds);

    // Automatically add court if there are at least 2 more people than the current courts allow
    if (!autoGrowCourtsForCount(newCount) && courts > Math.max(1, Math.floor(newCount / 2))) {
      const targetCourts = Math.max(1, Math.floor(newCount / 2));
      setCourts(targetCourts);
      setCourtPlayerCounts((prev) => prev.slice(0, targetCourts));
    }
  };

  const prevPlayersRef = useRef(players);
  useEffect(() => {
    if (players.length > prevPlayersRef.current.length) {
      const prevIds = new Set(prevPlayersRef.current.map((p) => p.id));
      const newPlayerIds = players.filter((p) => !prevIds.has(p.id)).map((p) => p.id);
      setSelectedIds((prev) => {
        const next = new Set(prev);
        for (const id of newPlayerIds) next.add(id);
        autoGrowCourtsForCount(next.size);
        return next;
      });
    }
    prevPlayersRef.current = players;
  }, [players, courts, maxCourts]);

  const togglePlayer = (id: string) => {
    if (selectedIds.has(id)) setStayTogetherPairs((pairs) => pairs.filter((pair) => !pair.includes(id)));
    const next = new Set(selectedIds);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    handlePlayerCountChange(next);
  };

  const selectAll = () => {
    handlePlayerCountChange(new Set(players.map((p) => p.id)));
  };

  const clearAll = () => {
    setStayTogetherPairs([]);
    setSelectedIds(new Set());
  };

  const decreaseCourts = () => {
    if (courts > 1) {
      const nextCourts = courts - 1;
      setCourts(nextCourts);
      setCourtPlayerCounts((previous) => {
        if (nextCourts * 4 <= count) {
          return Array.from({ length: nextCourts }, () => 4 as const);
        }
        return previous.slice(0, nextCourts);
      });
    }
  };

  const increaseCourts = () => {
    if (courts < Math.min(maxCourts, Math.floor(count / 2))) {
      const nextCourts = courts + 1;
      setCourts(nextCourts);
      setCourtPlayerCounts((previous) => {
        const currentCapacity = previous.slice(0, courts).reduce((sum, s) => sum + s, 0);
        const rem = count - currentCapacity;
        const nextSize: 2 | 3 | 4 = rem >= 4 ? 4 : rem >= 3 ? 3 : 2;
        return [...previous.slice(0, courts), nextSize];
      });
    }
  };

  const openAddSheet = (mode: "search" | "guest" = "search", initialSearch = "") => {
    setAddSheetMode(mode);
    setAddSheetInitialSearch(initialSearch);
    setIsAddSheetOpen(true);
  };

  const unavailableAddResult = async (): Promise<AddPlayerResult> => ({
    ok: false,
    error: "Unable to add player.",
  });

  const handleSubmit = () => {
    if (onSubmit) {
      onSubmit({
        courtCount: courts,
        courtPlayerCounts: courtPlayerCounts.slice(0, courts),
        selectedPlayerIds: Array.from(selectedIds),
        stayTogetherPairs,
      });
    }
  };

  const count = selectedIds.size;
  const capacity = courtPlayerCounts.slice(0, courts).reduce((sum, size) => sum + size, 0);

  const rebalanceChoices = useMemo(() => {
    return getCourtRebalanceChoices(count, courts, maxCourts);
  }, [count, courts, maxCourts]);

  const currentCourts = courtPlayerCounts.slice(0, courts);
  const isChoiceCurrent = (choice: CourtChoice) =>
    choice.courtCount === courts &&
    choice.courts.length === currentCourts.length &&
    choice.courts.every((s, i) => s === currentCourts[i]);

  return (
    <div className="attendance-manager space-y-6 pb-32 text-black">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
        {/* Court Count Card (Left column on desktop) */}
        <div className="lg:col-span-5 xl:col-span-5 space-y-6">
          <section className="bg-surface border-2 border-black rounded-2xl p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between gap-3">
              <h2 className="font-display text-2xl sm:text-3xl font-black uppercase text-black">
                Courts
              </h2>
              {!isEditingSession && <SetupCourtIllustration />}
            </div>

            {/* Quick Presets */}
            {rebalanceChoices.length > 1 && (
              <div className="space-y-2.5">
                <span className="font-display text-lg sm:text-xl font-black uppercase tracking-wider text-black block">
                  Quick Presets ({count} Present)
                </span>
                <div className="flex flex-col gap-2.5">
                  {rebalanceChoices.map((choice) => (
                    <CourtPresetCard
                      key={choice.id}
                      choice={choice}
                      presentCount={count}
                      courtCount={courts}
                      isSelected={isChoiceCurrent(choice)}
                      testId={`setup-preset-${choice.id}`}
                      onClick={() => {
                        setCourts(choice.courtCount);
                        setCourtPlayerCounts(choice.courts);
                      }}
                    />
                  ))}
                </div>
              </div>
            )}

            {/* Active Courts Counter */}
            <div className="flex items-center justify-between gap-3 pt-4 border-t border-divider">
              <div className="min-w-0">
                <span className="font-display text-lg sm:text-xl font-black uppercase tracking-wider text-black block">
                  Active Courts
                </span>
                  <span className="text-xs font-semibold text-neutral-500 block">
                    3p (2v1) &amp; 2p (1v1) are unrated
                  </span>
                </div>
                <CourtCountStepper
                  courts={courts}
                  canDecrease={courts > 1}
                  canIncrease={courts < Math.min(maxCourts, Math.floor(count / 2))}
                  onDecrease={decreaseCourts}
                  onIncrease={increaseCourts}
                />
              </div>

              {/* Individual Court Rows */}
              <CourtSizeRows
                courtPlayerCounts={courtPlayerCounts}
                courts={courts}
                onChange={(index, size) =>
                  setCourtPlayerCounts((previous) =>
                    previous.map((value, item) => (item === index ? size : value)),
                  )
                }
              />
          </section>
        </div>

        {/* Players Section (Right column on desktop) */}
        <div className="lg:col-span-7 xl:col-span-7 space-y-6">
          <section className="bg-surface border-2 border-black rounded-2xl p-5 sm:p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-display text-2xl sm:text-3xl font-black uppercase text-black">
                Attendance
              </h2>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={selectAll}
              className="text-sm font-bold text-black hover:underline p-1 cursor-pointer"
            >
              Select All
            </button>
            <span className="text-black font-bold">|</span>
            <button
              type="button"
              onClick={clearAll}
              className="text-sm font-bold text-neutral-600 hover:text-black hover:underline p-1 cursor-pointer"
            >
              Clear
            </button>
          </div>
        </div>

        {/* Search & Add Player Bar */}
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <SearchBar
            size="md"
            containerClassName="flex-1 min-w-[10rem]"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            onClear={() => setSearchQuery("")}
            clearAriaLabel="Clear player search"
            placeholder="Search players by name..."
            aria-label="Search players"
            data-testid="attendance-player-search"
          />
          <button
            type="button"
            onClick={() => openAddSheet("search", searchQuery.trim())}
            data-testid="open-add-player-sheet-button"
            aria-label="Add player or guest"
            className="shrink-0 inline-flex items-center gap-1 min-h-10 rounded-xl border-2 border-ink bg-white hover:bg-neutral-50 px-3 py-2 text-xs sm:text-sm font-black text-ink shadow-[2px_2px_0px_0px_#000] active:translate-x-0.5 active:translate-y-0.5 active:shadow-none transition-[transform,background-color,box-shadow] cursor-pointer touch-manipulation"
          >
            <UserPlusIcon className="h-3.5 w-3.5 shrink-0" />
            Add
          </button>
        </div>

        {/* Player Roster Grid */}
        {displayedPlayers.length === 0 ? (
          <div className="p-6 text-center rounded-xl border-2 border-dashed border-neutral-300 space-y-2.5">
            <p className="text-sm font-bold text-neutral-600">
              No roster players match &ldquo;{searchQuery}&rdquo;
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => openAddSheet("search", searchQuery.trim())}
                data-testid="search-outside-roster-button"
                className="inline-flex items-center gap-1.5 rounded-xl border-2 border-ink bg-white hover:bg-neutral-50 px-3 py-1.5 text-xs font-black text-ink shadow-[2px_2px_0px_0px_#000] active:translate-x-0.5 active:translate-y-0.5 cursor-pointer"
              >
                <UserPlusIcon className="h-3.5 w-3.5 shrink-0" />
                <span>Search outside roster</span>
              </button>
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                className="text-sm font-bold text-ink underline cursor-pointer"
              >
                Clear search
              </button>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {displayedPlayers.map((player) => {
              const isSelected = selectedIds.has(player.id);
              const isPinned = pinnedPlayerIds.has(player.id);
              return (
                <SelectablePlayerCard
                  key={player.id}
                  htmlFor={`player-check-${player.id}`}
                  dataTestId={`player-card-${player.name}`}
                  checked={isSelected}
                  onToggle={() => togglePlayer(player.id)}
                  activeClassName="bg-white border-black text-black shadow-[2px_2px_0px_0px_#000]"
                >
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="font-black text-base truncate">{player.name}</span>
                    </div>
                  </div>
                  <span className="text-xs font-bold text-neutral-600 shrink-0">
                    {formatDupr(player.rating)}
                  </span>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      togglePinnedPlayer(groupId, player.id);
                    }}
                    aria-label={isPinned ? `Unpin ${player.name}` : `Pin ${player.name} to top`}
                    title={isPinned ? "Unpin player" : "Pin player to top"}
                    data-testid={`pin-player-${player.name}`}
                    className={`p-1.5 rounded-lg border-2 border-black transition-[transform,background-color,box-shadow,border-color,color,opacity] cursor-pointer shadow-[1px_1px_0px_0px_#000] active:translate-x-0.5 active:translate-y-0.5 shrink-0 ${
                      isPinned
                        ? "bg-black text-accent hover:bg-neutral-800"
                        : "bg-white text-neutral-600 hover:text-black hover:bg-neutral-100"
                    }`}
                  >
                    <PinIcon className="w-3.5 h-3.5" filled={isPinned} />
                  </button>
                </SelectablePlayerCard>
              );
            })}
          </div>
        )}

      </section>
        </div>
      </div>

      <AddPlayerSheet
        isOpen={isAddSheetOpen}
        onClose={() => setIsAddSheetOpen(false)}
        groupId={groupId}
        mode="session"
        canManageAccounts={true}
        initialAddMode={addSheetMode}
        initialSearchUsername={addSheetInitialSearch}
        onAddAccount={onAddAccount ?? unavailableAddResult}
        onAddSharedGuest={onAddSharedGuest ?? unavailableAddResult}
        onAddGuest={onAddGuest ?? unavailableAddResult}
      />

      {/* Fixed Bottom Action Bar anchored right above mobile nav (and viewport bottom on desktop) */}
      <div className="mobile-action-bar session-fixed-action-bar bg-surface/95 backdrop-blur-md border-t-2 border-black">
        {(capacity > count || count < 2) && (
          <div
            role="alert"
            className="bg-rose-50 border-b border-rose-200 text-rose-900 px-4 py-2 text-xs sm:text-sm font-bold"
          >
            <div className="max-w-xl lg:max-w-5xl xl:max-w-6xl mx-auto">
              {count < 2
                ? "⚠ Select at least 2 players to continue."
                : `⚠ ${capacity} court spots vs. ${count} present — ${capacity - count} over`}
            </div>
          </div>
        )}
        <div className="px-4 pt-3">
          <div className="max-w-xl lg:max-w-5xl xl:max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0 text-left">
              <p className="text-base font-bold text-black tracking-tight">
                {count} players · {courts} court{courts > 1 ? "s" : ""}
              </p>
            </div>
            <Button
              type="button"
              variant="primary"
              size="lg"
              disabled={count < 2 || capacity > count || isPending}
              onClick={handleSubmit}
              data-testid="continue-to-pairings-button"
              className="flex-1 min-w-[11rem] max-w-xs text-lg"
            >
              {isPending
                ? "Saving..."
                : isEditingSession
                ? "Update Attendance"
                : submitLabel ?? "Continue to Pairings →"}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
