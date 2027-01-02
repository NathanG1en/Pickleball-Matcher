import { useMemo, useState } from "react";

import type { RosterPlayerSummary } from "@relly/api-client";
import { getCourtRebalanceChoices, type CourtChoice } from "@relly/core/matchmaking/court-rebalance";
import { sortPlayersWithPinned } from "@relly/core/players/sort-pinned";
import {
  addCourt,
  courtCapacity,
  fitCourtsToPlayers,
  removeSetupCourt,
  resizeCourt,
  type CourtSetup,
  type CourtSize,
} from "@relly/core/sessions/court-config";

const MAX_COURTS = 32;

/** Who is playing and on how many courts, before the session starts. Courts follow the head count. */
export function useAttendanceSetup(roster: readonly RosterPlayerSummary[]) {
  const [selectedIds, setSelectedIds] = useState<readonly string[]>([]);
  const [setup, setSetup] = useState<CourtSetup>({ courts: 1, sizes: [4] });
  const [search, setSearch] = useState("");

  const count = selectedIds.length;
  const capacity = courtCapacity(setup);
  const shown = useMemo(() => {
    const query = search.trim().toLowerCase();
    const pinned = new Set(roster.filter((player) => player.pinned).map((player) => player.id));
    return sortPlayersWithPinned(roster, pinned).filter((player) => player.name.toLowerCase().includes(query));
  }, [roster, search]);
  const choices = useMemo(() => getCourtRebalanceChoices(count, setup.courts, MAX_COURTS), [count, setup.courts]);

  const select = (ids: readonly string[]) => {
    setSelectedIds(ids);
    setSetup((current) => fitCourtsToPlayers(current, ids.length, MAX_COURTS));
  };

  return {
    selectedIds,
    count,
    setup,
    search,
    setSearch,
    shown,
    choices,
    /** Why the session can't continue yet, or null. */
    blocker:
      count < 2
        ? "Select at least 2 players to continue."
        : capacity > count
          ? `${capacity} court spots vs. ${count} present — ${capacity - count} over`
          : null,
    toggle: (id: string) => select(selectedIds.includes(id) ? selectedIds.filter((item) => item !== id) : [...selectedIds, id]),
    selectAll: () => select(roster.map((player) => player.id)),
    clear: () => setSelectedIds([]),
    /** A player just added to the roster is playing too. */
    include: (id: string) => {
      setSelectedIds((current) => (current.includes(id) ? current : [...current, id]));
      setSetup((current) => {
        const fitted = fitCourtsToPlayers(current, count + 1, MAX_COURTS);
        return fitted.courts > current.courts ? fitted : current;
      });
    },
    canAddCourt: setup.courts < Math.min(MAX_COURTS, Math.floor(count / 2)),
    addCourt: () => setSetup((current) => addCourt(current, count) ?? current),
    removeCourt: () => setSetup((current) => removeSetupCourt(current, count)),
    resizeCourt: (index: number, size: CourtSize) => setSetup((current) => resizeCourt(current, index, size)),
    applyChoice: (choice: CourtChoice) => setSetup({ courts: choice.courtCount, sizes: [...choice.courts] }),
  };
}

export type AttendanceSetup = ReturnType<typeof useAttendanceSetup>;
