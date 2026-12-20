"use client";

import { useState, useEffect, useMemo } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import type { PublicGroupRecord } from "@/lib/domain/types";
import { joinPublicGroupAction } from "@/app/actions/player-account";
import { saveRecentGroup } from "@/lib/storage/recent-groups";
import { replaceQueryParam, TAB_URL_UPDATED_EVENT } from "@/lib/navigation/tab-memory";
import { Alert, EmptyState } from "@/components/ui";
import { SearchIcon, XIcon, ChevronRightIcon } from "@/components/ui/icons";

const emptyActionClass =
  "inline-flex min-h-11 items-center rounded-xl border-2 border-black px-4 text-sm font-bold shadow-[2px_2px_0px_0px_#000] active:translate-x-0.5 active:translate-y-0.5 active:shadow-none transition-[transform,background-color,box-shadow,border-color,color,opacity]";

export function PublicGroupList({
  groups,
  isSignedIn,
  query = "",
  initialQuery,
  initialFilter = "all",
}: {
  groups: readonly PublicGroupRecord[];
  isSignedIn: boolean;
  query?: string;
  initialQuery?: string;
  initialFilter?: "all" | "my-groups";
}) {
  const router = useRouter();
  const initial = (initialQuery ?? query).trim();
  const [searchQuery, setSearchQuery] = useState(initial);
  const [filterTab, setFilterTab] = useState<"all" | "my-groups">(initialFilter);
  const [pendingGroup, setPendingGroup] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleSelectFilter = (tab: "all" | "my-groups") => {
    setFilterTab(tab);
    replaceQueryParam("filter", tab === "my-groups" ? "my-groups" : null);
  };

  // Sync URL search param as query changes
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (searchQuery.trim()) {
      params.set("q", searchQuery.trim());
    } else {
      params.delete("q");
    }
    const newUrl = `${window.location.pathname}${params.toString() ? `?${params.toString()}` : ""}`;
    window.history.replaceState(null, "", newUrl);
    window.dispatchEvent(new Event(TAB_URL_UPDATED_EVENT));
  }, [searchQuery]);

  const trimmedQuery = searchQuery.trim().toLowerCase();

  const filteredGroups = useMemo(() => {
    return groups.filter((group) => {
      // 1. Tab filter
      if (filterTab === "my-groups") {
        const isMyGroup = Boolean(group.isMember || group.isHost || group.isOrganizer);
        if (!isMyGroup) return false;
      }

      // 2. Search query filter
      if (trimmedQuery) {
        if (!group.name.toLowerCase().includes(trimmedQuery)) {
          return false;
        }
      }

      return true;
    });
  }, [groups, filterTab, trimmedQuery]);

  const join = async (groupId: string, groupName: string) => {
    setPendingGroup(groupId);
    setError(null);
    const result = await joinPublicGroupAction({ groupId });
    if (result.ok) {
      saveRecentGroup({ id: groupId, name: groupName });
      router.refresh();
    } else {
      setError(result.error);
    }
    setPendingGroup(null);
  };

  return (
    <div className="space-y-4">
      {error && <Alert variant="danger">{error}</Alert>}

      {/* Search Input & Segmented Toggle */}
      <div className="space-y-3">
        <div className="relative w-full">
          <span className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-neutral-500">
            <SearchIcon className="w-4 h-4" />
          </span>
          <input
            id="group-search"
            data-tour="group-search"
            name="q"
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by group name"
            aria-label="Search public groups"
            className="w-full pl-10 pr-9 py-2.5 bg-white border-2 border-black rounded-xl text-sm font-bold text-black placeholder-neutral-400 shadow-[2px_2px_0px_0px_#000] focus:outline-none focus:shadow-[3px_3px_0px_0px_#000] transition-shadow"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery("")}
              aria-label="Clear search"
              className="absolute inset-y-0 right-0 pr-3 flex items-center text-neutral-500 hover:text-black cursor-pointer"
            >
              <XIcon className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Compact Segmented Toggle: All vs My Groups */}
        <div
          role="tablist"
          aria-label="Filter groups"
          data-tour="group-filter"
          className="flex items-center gap-1 p-1 bg-neutral-100 rounded-xl border-2 border-black w-fit"
        >
          <button
            type="button"
            role="tab"
            aria-selected={filterTab === "all"}
            onClick={() => handleSelectFilter("all")}
            className={`px-3 py-1 rounded-lg text-xs font-bold transition-[transform,background-color,box-shadow,border-color,color,opacity] cursor-pointer ${
              filterTab === "all"
                ? "bg-black text-white shadow-[1px_1px_0px_0px_#000]"
                : "text-neutral-700 hover:text-black hover:bg-neutral-200"
            }`}
          >
            All
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={filterTab === "my-groups"}
            onClick={() => handleSelectFilter("my-groups")}
            className={`px-3 py-1 rounded-lg text-xs font-bold transition-[transform,background-color,box-shadow,border-color,color,opacity] cursor-pointer ${
              filterTab === "my-groups"
                ? "bg-black text-white shadow-[1px_1px_0px_0px_#000]"
                : "text-neutral-700 hover:text-black hover:bg-neutral-200"
            }`}
          >
            My Groups
          </button>
        </div>
      </div>

      {/* Empty States */}
      {filteredGroups.length === 0 ? (
        trimmedQuery ? (
          <EmptyState
            data-testid="public-groups-no-results"
            title={`No groups match “${searchQuery.trim()}”`}
            description="Check the spelling, try another name, or clear the search. Private groups never appear in search."
            action={
              <div className="flex flex-wrap items-center justify-center gap-2.5">
                <Link
                  href="/players/groups"
                  onClick={() => setSearchQuery("")}
                  className={`${emptyActionClass} bg-white hover:bg-neutral-100`}
                >
                  Clear search
                </Link>
                {filterTab === "my-groups" && (
                  <button
                    type="button"
                    onClick={() => setFilterTab("all")}
                    className={`${emptyActionClass} bg-black text-white hover:bg-neutral-800 cursor-pointer`}
                  >
                    Show all groups
                  </button>
                )}
                {!isSignedIn && (
                  <Link
                    href={`/player-signup?next=${encodeURIComponent("/setup")}`}
                    className={`${emptyActionClass} bg-[#ccff00] hover:bg-[#b8eb00]`}
                  >
                    Create an account
                  </Link>
                )}
              </div>
            }
          />
        ) : filterTab === "my-groups" ? (
          <EmptyState
            data-testid="my-groups-empty"
            title="No groups joined yet"
            description="You haven't joined or hosted any groups yet. Switch to “All” to discover public groups or create a new group."
            action={
              <button
                type="button"
                onClick={() => setFilterTab("all")}
                className={`${emptyActionClass} bg-black text-white hover:bg-neutral-800 cursor-pointer`}
              >
                Discover groups
              </button>
            }
          />
        ) : (
          <EmptyState
            data-testid="public-groups-empty"
            title="No public groups yet"
            description="Most groups are private. Ask your organizer for an invite link, or start a group of your own."
            action={
              isSignedIn ? undefined : (
                <Link
                  href={`/player-signup?next=${encodeURIComponent("/setup")}`}
                  className={`${emptyActionClass} bg-[#ccff00] hover:bg-[#b8eb00]`}
                >
                  Create an account
                </Link>
              )
            }
          />
        )
      ) : (
        <div data-tour="group-list" className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {filteredGroups.map((group) => {
            const isMemberOrHost = Boolean(group.isMember || group.isHost || group.isOrganizer);

            return (
              <article
                key={group.id}
                data-testid={`group-card-${group.id}`}
                data-tour="group-card"
                className="group relative flex items-center justify-between gap-3.5 rounded-2xl border-2 border-black bg-[#FFFDF7] p-4 sm:p-5 shadow-[3px_3px_0px_0px_#000] hover:bg-[#fff9e6] hover:translate-x-[-1px] hover:translate-y-[-1px] hover:shadow-[4px_4px_0px_0px_#000] active:translate-x-0.5 active:translate-y-0.5 active:shadow-[1px_1px_0px_0px_#000] transition-[transform,background-color,box-shadow,border-color,color,opacity] cursor-pointer"
              >
                <Link
                  href={`/g/${group.id}`}
                  className="absolute inset-0 z-0 rounded-2xl"
                  aria-label={`View ${group.name}`}
                />

                <div className="min-w-0 flex-1 space-y-1 relative z-10 pointer-events-none">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h2 className="line-clamp-2 font-display text-xl font-black text-black leading-snug break-words [overflow-wrap:anywhere]">
                      {group.name}
                    </h2>
                    {group.isHost ? (
                      <span className="rounded-md border-2 border-black bg-[#fde047] px-1.5 py-0.5 text-xs font-bold whitespace-nowrap">
                        Host
                      </span>
                    ) : group.isOrganizer ? (
                      <span className="rounded-md border-2 border-black bg-[#bae6fd] px-1.5 py-0.5 text-xs font-bold whitespace-nowrap">
                        Organizer
                      </span>
                    ) : group.isMember ? (
                      <span className="rounded-md border-2 border-black bg-[#ccff00] px-1.5 py-0.5 text-xs font-bold whitespace-nowrap">
                        Member
                      </span>
                    ) : null}
                  </div>
                  <p className="text-xs font-bold text-neutral-600">
                    {group.playerCount} active player{group.playerCount === 1 ? "" : "s"}
                  </p>
                </div>

                {isMemberOrHost ? (
                  <div className="flex items-center text-neutral-600 group-hover:text-black group-hover:translate-x-0.5 transition-[transform,background-color,box-shadow,border-color,color,opacity] shrink-0 ml-1 relative z-10 pointer-events-none">
                    <ChevronRightIcon className="w-5 h-5 stroke-[2.5]" />
                  </div>
                ) : (
                  <div className="relative z-10 shrink-0 ml-1">
                    {isSignedIn ? (
                      <button
                        type="button"
                        data-tour="join-group-btn"
                        onClick={(e) => {
                          e.stopPropagation();
                          join(group.id, group.name);
                        }}
                        disabled={pendingGroup !== null}
                        className="rounded-xl border-2 border-black bg-black text-white px-3.5 py-1.5 text-xs sm:text-sm font-bold shadow-[2px_2px_0px_0px_#000] hover:bg-neutral-800 active:translate-x-0.5 active:translate-y-0.5 disabled:cursor-not-allowed disabled:shadow-none disabled:bg-neutral-400 disabled:text-neutral-200 disabled:border-neutral-400 cursor-pointer whitespace-nowrap"
                      >
                        {pendingGroup === group.id ? "Joining…" : "Join"}
                      </button>
                    ) : (
                      <Link
                        href="/player-login"
                        className="rounded-xl border-2 border-black bg-black text-white px-3.5 py-1.5 text-xs sm:text-sm font-bold shadow-[2px_2px_0px_0px_#000] hover:bg-neutral-800 active:translate-x-0.5 active:translate-y-0.5 cursor-pointer whitespace-nowrap"
                      >
                        Sign in to join
                      </Link>
                    )}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
