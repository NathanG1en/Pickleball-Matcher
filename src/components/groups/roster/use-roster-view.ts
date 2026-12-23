"use client";

import { useCallback, useMemo, useState } from "react";
import type { GroupOrganizerRecord, PlayerRecord } from "@/lib/domain/types";
import {
  canViewGroupPlayerDetails,
  createRosterSortComparator,
  type RosterSortOption,
} from "@/lib/players/roster-helpers";
import { sortPlayersWithPinned } from "@/components/players/pinned-players";

export type RosterFilterType = "all" | "pinned" | "organizers" | "members" | "guests" | "male" | "female";

export interface RosterViewOptions {
  readonly players: readonly PlayerRecord[];
  readonly organizers: readonly GroupOrganizerRecord[];
  readonly pinnedPlayerIds: ReadonlySet<string>;
  readonly currentAccountId?: string | null;
  readonly isGroupMember: boolean;
}

/** The roster's search, filter and sort, with the counts each filter shows (#291). */
export function useRosterView({ players, organizers, pinnedPlayerIds, currentAccountId, isGroupMember }: RosterViewOptions) {
  const [searchQuery, setSearchQuery] = useState("");
  const [sortOption, setSortOption] = useState<RosterSortOption>("name_asc");
  const [filterType, setFilterType] = useState<RosterFilterType>("all");
  const [isRosterExpanded, setIsRosterExpanded] = useState(false);

  const { pinnedCount, organizerCount, memberCount, guestCount } = useMemo(() => {
    let pinned = 0;
    let org = 0;
    let members = 0;
    let guests = 0;
    for (const p of players) {
      if (pinnedPlayerIds.has(p.id)) pinned += 1;
      if (p.accountId) {
        members += 1;
        if (organizers.some((o) => o.accountId === p.accountId)) org += 1;
      } else {
        guests += 1;
      }
    }
    return { pinnedCount: pinned, organizerCount: org, memberCount: members, guestCount: guests };
  }, [players, organizers, pinnedPlayerIds]);
  const canViewPlayerDetails = useCallback(
    (player: PlayerRecord) => canViewGroupPlayerDetails(player, currentAccountId, isGroupMember),
    [currentAccountId, isGroupMember],
  );

  const maleCount = useMemo(
    () => players.filter((p) => canViewPlayerDetails(p) && p.gender === "male").length,
    [players, canViewPlayerDetails],
  );
  const femaleCount = useMemo(
    () => players.filter((p) => canViewPlayerDetails(p) && p.gender === "female").length,
    [players, canViewPlayerDetails],
  );
  const hasGenderData = maleCount > 0 || femaleCount > 0;

  const filteredAndSortedPlayers = useMemo(() => {
    const seen = new Set<string>();
    const uniquePlayers = players.filter((p) => {
      if (seen.has(p.id)) return false;
      seen.add(p.id);
      return true;
    });

    const q = searchQuery.trim().toLowerCase();
    let result = uniquePlayers;
    if (q) {
      result = result.filter((p) => {
        const organizer = p.accountId ? organizers.find((o) => o.accountId === p.accountId) : undefined;
        const uName = p.username || organizer?.username || "";
        return (
          p.name.toLowerCase().includes(q) ||
          uName.toLowerCase().includes(q.replace(/^@/, ""))
        );
      });
    }

    if (filterType === "pinned") {
      result = result.filter((p) => pinnedPlayerIds.has(p.id));
    } else if (filterType === "organizers") {
      result = result.filter((p) => p.accountId && organizers.some((o) => o.accountId === p.accountId));
    } else if (filterType === "members") {
      result = result.filter((p) => Boolean(p.accountId));
    } else if (filterType === "guests") {
      result = result.filter((p) => !p.accountId);
    } else if (filterType === "male" || filterType === "female") {
      result = result.filter((p) => canViewPlayerDetails(p) && p.gender === filterType);
    }

    const compareFn = createRosterSortComparator(sortOption, canViewPlayerDetails);

    return sortPlayersWithPinned(result, pinnedPlayerIds, undefined, compareFn);
  }, [players, organizers, pinnedPlayerIds, searchQuery, filterType, sortOption, canViewPlayerDetails]);

  const isNarrowed = Boolean(searchQuery) || filterType !== "all";

  return {
    searchQuery,
    setSearchQuery,
    sortOption,
    setSortOption,
    filterType,
    setFilterType,
    resetFilters: () => {
      setSearchQuery("");
      setFilterType("all");
    },
    isNarrowed,
    filterOptions: [
      { value: "all", label: `All (${players.length})` },
      { value: "pinned", label: `Pinned (${pinnedCount})` },
      { value: "organizers", label: `Organizers (${organizerCount})` },
      { value: "members", label: `Members (${memberCount})` },
      { value: "guests", label: `Guests (${guestCount})` },
      ...(hasGenderData
        ? [
            { value: "male", label: `Male (${maleCount})` },
            { value: "female", label: `Female (${femaleCount})` },
          ]
        : []),
    ],
    canViewPlayerDetails,
    filteredAndSortedPlayers,
    /** The first five until expanded; everything while searching or filtering. */
    visiblePlayers: isRosterExpanded || isNarrowed ? filteredAndSortedPlayers : filteredAndSortedPlayers.slice(0, 5),
    isRosterExpanded,
    toggleExpanded: () => setIsRosterExpanded((prev) => !prev),
  };
}

export type RosterView = ReturnType<typeof useRosterView>;
