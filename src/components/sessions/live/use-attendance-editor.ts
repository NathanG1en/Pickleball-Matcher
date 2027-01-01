"use client";

import { useMemo, useState, type Dispatch, type SetStateAction } from "react";
import {
  addGuestAccountToGroupAction,
  addPlayerByAccountIdAction,
  type SearchPlayerResult,
} from "@/app/actions/players";
import { addSessionGuestAction, changeAttendanceAction } from "@/app/actions/sessions";
import type { AddGuestInput, AddPlayerResult } from "@/components/players/add-player-sheet";
import { sortPlayersWithPinned } from "@/components/players/pinned-players";
import { createIdempotencyKey } from "@/lib/utils/idempotency";
import type { LiveSessionEvent } from "@/lib/rounds/live-session-reducer";
import type {
  AttendanceRecord,
  PlayerRecord,
  SessionRecord,
  SharedGroupGuestSummary,
  StartedRoundRecord,
} from "@/lib/domain/types";

/**
 * The settings modal's attendance tab (#291): searching the roster, marking players present
 * or away, and adding a guest mid-session. A change can bring up the court presets and, when
 * nothing would be lost, send the round in progress back to setup once the modal closes.
 */
export function useAttendanceEditor({
  groupId,
  currentSession,
  sessionPlayers,
  setSessionPlayers,
  currentAttendance,
  pinnedPlayerIds,
  inProgressRound,
  canReturnToSetup,
  initialAddGuestOpen,
  dispatch,
  setError,
  setIsPending,
  showToast,
  noteAttendanceChanged,
}: {
  groupId: string;
  currentSession: SessionRecord;
  sessionPlayers: readonly PlayerRecord[];
  setSessionPlayers: Dispatch<SetStateAction<readonly PlayerRecord[]>>;
  currentAttendance: readonly AttendanceRecord[];
  pinnedPlayerIds: ReadonlySet<string>;
  /** The round being played, if any. */
  inProgressRound: StartedRoundRecord | null;
  canReturnToSetup: boolean;
  initialAddGuestOpen: boolean;
  dispatch: Dispatch<LiveSessionEvent>;
  setError: (message: string | null) => void;
  setIsPending: (pending: boolean) => void;
  showToast: (message: string) => void;
  noteAttendanceChanged: (returnRoundToSetup: boolean) => void;
}) {
  const [searchQuery, setSearchQuery] = useState("");
  const [isAddSheetOpen, setIsAddSheetOpen] = useState(initialAddGuestOpen);
  const [addSheetMode, setAddSheetMode] = useState<"search" | "guest">(
    initialAddGuestOpen ? "guest" : "search",
  );
  const [addSheetInitialSearch, setAddSheetInitialSearch] = useState("");

  const sortedPlayers = useMemo(
    () => sortPlayersWithPinned(sessionPlayers.filter((p) => p.active), pinnedPlayerIds),
    [sessionPlayers, pinnedPlayerIds],
  );
  const displayedPlayers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return sortedPlayers;
    return sortedPlayers.filter((p) => p.name.toLowerCase().includes(q));
  }, [sortedPlayers, searchQuery]);

  const isPresentNow = (playerId: string) => {
    const rec = currentAttendance.find((a) => a.playerId === playerId);
    return rec ? rec.leftRound === null : false;
  };

  const toggleAttendance = async (playerId: string, currentlyPresent: boolean) => {
    setIsPending(true);
    setError(null);
    try {
      const res = await changeAttendanceAction({
        groupId,
        sessionId: currentSession.id,
        playerId,
        present: !currentlyPresent,
        sessionVersion: currentSession.version,
        idempotencyKey: createIdempotencyKey(`att_${playerId}`),
      });
      if (res.ok) {
        const existingRecord = currentAttendance.find((a) => a.playerId === playerId);
        const isPlaying = inProgressRound?.matchPlayers.some((mp) => mp.playerId === playerId) ?? false;
        noteAttendanceChanged(Boolean(inProgressRound) && !currentlyPresent && !isPlaying && canReturnToSetup);
        dispatch({
          type: "attendanceChanged",
          playerId,
          wasPresent: currentlyPresent,
          existingRecord,
          inProgressRoundId: inProgressRound ? inProgressRound.round.id : null,
          sessionId: currentSession.id,
          currentRoundNumber: currentSession.currentRoundNumber,
        });
      } else {
        setError(res.error);
      }
    } catch {
      setError("Failed to update attendance.");
    } finally {
      setIsPending(false);
    }
  };

  const recordJoinedPlayer = (newPlayer: PlayerRecord) => {
    noteAttendanceChanged(Boolean(inProgressRound) && canReturnToSetup);
    setSessionPlayers((prev) => (prev.some((p) => p.id === newPlayer.id) ? prev : [...prev, newPlayer]));
    dispatch({
      type: "guestJoined",
      playerId: newPlayer.id,
      inProgressRoundId: inProgressRound ? inProgressRound.round.id : null,
      sessionId: currentSession.id,
      currentRoundNumber: currentSession.currentRoundNumber,
    });
    showToast(`Added ${newPlayer.name} to session!`);
  };

  const checkInNewMember = async (newPlayer: PlayerRecord): Promise<AddPlayerResult> => {
    setError(null);
    try {
      const res = await changeAttendanceAction({
        groupId,
        sessionId: currentSession.id,
        playerId: newPlayer.id,
        present: true,
        sessionVersion: currentSession.version,
        idempotencyKey: createIdempotencyKey(`att_${newPlayer.id}`),
      });
      if (!res.ok) {
        return { ok: false, error: res.error ?? "Failed to mark player present." };
      }
      recordJoinedPlayer(newPlayer);
      return { ok: true };
    } catch {
      return { ok: false, error: "Failed to mark player present." };
    }
  };

  const addAccount = async (account: SearchPlayerResult): Promise<AddPlayerResult> => {
    try {
      const res = await addPlayerByAccountIdAction({ groupId, accountId: account.accountId });
      if (!res.ok) return { ok: false, error: res.error ?? "Failed to add player." };
      return checkInNewMember(res.data);
    } catch {
      return { ok: false, error: "Failed to add player." };
    }
  };

  const addSharedGuest = async (guest: SharedGroupGuestSummary): Promise<AddPlayerResult> => {
    try {
      const res = await addGuestAccountToGroupAction({ groupId, guestAccountId: guest.guestAccountId });
      if (!res.ok) return { ok: false, error: res.error ?? "Failed to add guest." };
      return checkInNewMember(res.data);
    } catch {
      return { ok: false, error: "Failed to add guest." };
    }
  };

  const addGuest = async (input: AddGuestInput): Promise<AddPlayerResult> => {
    setError(null);
    try {
      const res = await addSessionGuestAction({
        groupId,
        sessionId: currentSession.id,
        guestName: input.name,
        gender: input.gender,
        initialRating: input.rating,
      });

      if (!res.ok) {
        return { ok: false, error: res.error ?? "Failed to add guest player." };
      }
      recordJoinedPlayer(res.data);
      return { ok: true };
    } catch {
      return { ok: false, error: "Failed to add guest player." };
    }
  };

  const openAddSheet = (mode: "search" | "guest" = "search", initialSearch = "") => {
    setAddSheetMode(mode);
    setAddSheetInitialSearch(initialSearch);
    setIsAddSheetOpen(true);
  };

  return {
    searchQuery,
    setSearchQuery,
    displayedPlayers,
    presentPlayers: displayedPlayers.filter((p) => isPresentNow(p.id)),
    absentPlayers: displayedPlayers.filter((p) => !isPresentNow(p.id)),
    isPresentNow,
    toggleAttendance,
    addSheet: {
      isOpen: isAddSheetOpen,
      mode: addSheetMode,
      initialSearch: addSheetInitialSearch,
      open: openAddSheet,
      close: () => setIsAddSheetOpen(false),
      addAccount,
      addSharedGuest,
      addGuest,
    },
  };
}
