"use client";

import { useMemo, useState, type Dispatch, type FormEvent, type SetStateAction } from "react";
import { addSessionGuestAction, changeAttendanceAction } from "@/app/actions/sessions";
import { sortPlayersWithPinned } from "@/components/players/pinned-players";
import { createIdempotencyKey } from "@/lib/utils/idempotency";
import type { LiveSessionEvent } from "@/lib/rounds/live-session-reducer";
import type { AttendanceRecord, PlayerRecord, SessionRecord, StartedRoundRecord } from "@/lib/domain/types";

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
  const [guestName, setGuestName] = useState("");
  const [guestGender, setGuestGender] = useState<"male" | "female">("male");
  const [guestRating, setGuestRating] = useState(3.5);
  const [isAddGuestOpen, setIsAddGuestOpen] = useState(initialAddGuestOpen);
  const [isAddingGuest, setIsAddingGuest] = useState(false);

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

  const addGuest = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = guestName.trim();
    if (!trimmed || isAddingGuest) return;

    setIsAddingGuest(true);
    setError(null);
    try {
      const res = await addSessionGuestAction({
        groupId,
        sessionId: currentSession.id,
        guestName: trimmed,
        gender: guestGender,
        initialRating: guestRating,
      });

      if (res.ok) {
        const newPlayer = res.data;
        noteAttendanceChanged(Boolean(inProgressRound) && canReturnToSetup);
        setSessionPlayers((prev) => [...prev, newPlayer]);
        dispatch({
          type: "guestJoined",
          playerId: newPlayer.id,
          inProgressRoundId: inProgressRound ? inProgressRound.round.id : null,
          sessionId: currentSession.id,
          currentRoundNumber: currentSession.currentRoundNumber,
        });
        setGuestName("");
        setGuestGender("male");
        setGuestRating(3.5);
        showToast(`Added ${newPlayer.name} to session!`);
      } else {
        setError(res.error);
      }
    } catch {
      setError("Failed to add guest player.");
    } finally {
      setIsAddingGuest(false);
    }
  };

  return {
    searchQuery,
    setSearchQuery,
    displayedPlayers,
    presentPlayers: displayedPlayers.filter((p) => isPresentNow(p.id)),
    absentPlayers: displayedPlayers.filter((p) => !isPresentNow(p.id)),
    isPresentNow,
    toggleAttendance,
    guest: {
      isOpen: isAddGuestOpen,
      setIsOpen: setIsAddGuestOpen,
      name: guestName,
      gender: guestGender,
      rating: guestRating,
      setName: setGuestName,
      setGender: setGuestGender,
      setRating: setGuestRating,
      isAdding: isAddingGuest,
      add: addGuest,
    },
  };
}
