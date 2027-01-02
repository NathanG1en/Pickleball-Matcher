"use client";

import { useEffect, useMemo, useSyncExternalStore } from "react";
export { sortPlayersWithPinned } from "@relly/core/players/sort-pinned";
import { setPlayerPinnedAction } from "@/app/actions/group-organizers";

const getStorageKey = (groupId: string) => `pickleball_pinned_players_${groupId}`;
const lastSyncedServerKeyByGroup = new Map<string, string>();

export function getPinnedPlayersSnapshot(groupId: string): string {
  if (typeof window === "undefined") return "[]";
  try {
    return localStorage.getItem(getStorageKey(groupId)) || "[]";
  } catch {
    return "[]";
  }
}

export function getPinnedPlayers(groupId: string): string[] {
  try {
    const raw = getPinnedPlayersSnapshot(groupId);
    return JSON.parse(raw);
  } catch {
    return [];
  }
}

function applyLocalPinState(groupId: string, playerId: string, pinned: boolean): void {
  const existing = new Set<string>(getPinnedPlayers(groupId));
  if (pinned) {
    existing.add(playerId);
  } else {
    existing.delete(playerId);
  }
  localStorage.setItem(getStorageKey(groupId), JSON.stringify(Array.from(existing)));
  window.dispatchEvent(new Event(`pickleball_pinned_players_changed_${groupId}`));
}

export function togglePinnedPlayer(groupId: string, playerId: string): boolean {
  if (typeof window === "undefined") return false;
  try {
    const existing = new Set<string>(getPinnedPlayers(groupId));
    const nextPinned = !existing.has(playerId);
    applyLocalPinState(groupId, playerId, nextPinned);

    if (process.env.NODE_ENV !== "test") {
      void setPlayerPinnedAction({ groupId, playerId, pinned: nextPinned })
        .then((res) => {
          if (!res.ok) {
            applyLocalPinState(groupId, playerId, !nextPinned);
          }
        })
        .catch(() => {
          applyLocalPinState(groupId, playerId, !nextPinned);
        });
    }

    return nextPinned;
  } catch {
    return false;
  }
}

export function setPinnedPlayers(groupId: string, playerIds: readonly string[]): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(getStorageKey(groupId), JSON.stringify(playerIds));
    window.dispatchEvent(new Event(`pickleball_pinned_players_changed_${groupId}`));
  } catch {
    // Ignore storage quota or private-browsing errors
  }
}

export function subscribePinnedPlayers(groupId: string, callback: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const handler = () => callback();
  const eventName = `pickleball_pinned_players_changed_${groupId}`;
  window.addEventListener("storage", handler);
  window.addEventListener(eventName, handler);
  return () => {
    window.removeEventListener("storage", handler);
    window.removeEventListener(eventName, handler);
  };
}

export function usePinnedPlayerIds(
  groupId: string,
  players?: readonly { id: string; pinned?: boolean }[],
): Set<string> {
  const isTest = process.env.NODE_ENV === "test";

  const hasServerPinned = Boolean(players?.some((p) => typeof p.pinned === "boolean"));
  const serverPinnedIds = useMemo(() => {
    if (!hasServerPinned || !players) return null;
    return players
      .filter((p) => p.pinned)
      .map((p) => p.id)
      .sort();
  }, [hasServerPinned, players]);
  const serverKey = serverPinnedIds ? serverPinnedIds.join(",") : null;

  useEffect(() => {
    if (!serverPinnedIds || serverKey === null) return;
    if (lastSyncedServerKeyByGroup.get(groupId) === serverKey) return;
    lastSyncedServerKeyByGroup.set(groupId, serverKey);
    setPinnedPlayers(groupId, serverPinnedIds);
  }, [groupId, serverKey, serverPinnedIds]);

  const snapshot = useSyncExternalStore(
    (callback) => subscribePinnedPlayers(groupId, callback),
    () => getPinnedPlayersSnapshot(groupId),
    () => (isTest ? getPinnedPlayersSnapshot(groupId) : "[]")
  );

  return useMemo(() => {
    try {
      return new Set<string>(JSON.parse(snapshot));
    } catch {
      return new Set<string>();
    }
  }, [snapshot]);
}
