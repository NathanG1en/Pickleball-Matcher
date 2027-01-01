"use client";

import { useMemo, useState } from "react";
import type { AttendanceRecord, PlayerRecord } from "@/lib/domain/types";

/**
 * The open play roster and check-ins as this screen sees them (#291): the server's lists, plus
 * players and check-ins added here that the server has not sent back yet.
 */
export function useOpenPlayRoster({
  sessionId,
  players,
  attendance,
}: {
  sessionId: string;
  players: readonly PlayerRecord[];
  attendance: readonly AttendanceRecord[];
}) {
  const [prevPlayers, setPrevPlayers] = useState(players);
  const [localPlayers, setLocalPlayers] = useState<readonly PlayerRecord[]>(players);
  if (players !== prevPlayers) {
    setPrevPlayers(players);
    const serverIds = new Set(players.map((p) => p.id));
    const pendingLocal = localPlayers.filter((p) => !serverIds.has(p.id));
    setLocalPlayers([...players, ...pendingLocal]);
  }

  const [prevAttendance, setPrevAttendance] = useState(attendance);
  const [localAttendance, setLocalAttendance] = useState<readonly AttendanceRecord[]>(attendance);
  if (attendance !== prevAttendance) {
    setPrevAttendance(attendance);
    const serverPids = new Set(attendance.map((a) => a.playerId));
    const pendingLocal = localAttendance.filter((a) => !serverPids.has(a.playerId));
    setLocalAttendance([...attendance, ...pendingLocal]);
  }

  const playerMap = useMemo(() => new Map<string, PlayerRecord>(localPlayers.map((p) => [p.id, p])), [localPlayers]);

  const presentAttendance = localAttendance.filter((a) => a.leftRound === null);
  const presentPlayerIds = useMemo(() => new Set(presentAttendance.map((a) => a.playerId)), [presentAttendance]);
  const checkedInPlayers = useMemo(
    () =>
      localPlayers
        .filter((p) => presentPlayerIds.has(p.id) && p.active)
        .sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: "base" })),
    [localPlayers, presentPlayerIds],
  );

  const checkInRecord = (playerId: string): AttendanceRecord => ({ sessionId, playerId, joinedRound: 1, leftRound: null });

  return {
    localPlayers,
    localAttendance,
    /** For the sync, which replaces both lists with the server's. */
    setLocalPlayers,
    setLocalAttendance,
    playerMap,
    presentPlayerIds,
    checkedInPlayers,
    /** Adds a player to the roster here, unless they are on it already. */
    addPlayer: (player: PlayerRecord) =>
      setLocalPlayers((prev) => (prev.some((p) => p.id === player.id) ? prev : [...prev, player])),
    /** Shows a player as checked in, replacing any earlier check-in of theirs. */
    markCheckedIn: (playerId: string) =>
      setLocalAttendance((prev) => [...prev.filter((a) => a.playerId !== playerId), checkInRecord(playerId)]),
    /** Shows a player as having left now. */
    markLeft: (playerId: string, leftAt: Date) =>
      setLocalAttendance((prev) =>
        prev.map((a) => (a.playerId === playerId ? { ...a, leftRound: 1, leftAt } : a)),
      ),
    /** Adds imported players to the roster and checks them all in. */
    addImported: (importedPlayers: readonly PlayerRecord[]) => {
      setLocalPlayers((prev) => {
        const existingIds = new Set(prev.map((p) => p.id));
        const newlyCreated = importedPlayers.filter((p) => !existingIds.has(p.id));
        return newlyCreated.length > 0 ? [...prev, ...newlyCreated] : prev;
      });
      setLocalAttendance((prev) => {
        const importedIds = new Set(importedPlayers.map((p) => p.id));
        const retained = prev.filter((a) => !importedIds.has(a.playerId));
        return [...retained, ...importedPlayers.map((p) => checkInRecord(p.id))];
      });
    },
  };
}

export type OpenPlayRoster = ReturnType<typeof useOpenPlayRoster>;
