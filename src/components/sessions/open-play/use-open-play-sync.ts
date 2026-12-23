"use client";

import { useEffect, useRef, type Dispatch, type SetStateAction } from "react";

import type { AttendanceRecord, PlayerRecord, SessionRecord, SessionGame } from "@/lib/domain/types";
import { getSessionPollDelay } from "@/lib/sessions/adaptive-polling";
import {
  mergeSyncedAttendance,
  mergeSyncedGames,
  mergeSyncedPlayers,
  reviveSyncData,
  type OpenPlaySyncResponse,
} from "@/lib/open-play/open-play-sync";

/**
 * Keeps a live open play session in step across devices (#233). It polls a GET route handler,
 * so background sync never blocks a server action. The server returns an opaque fingerprint
 * after the first poll, which is sent back instead of roster details in the URL. Polling slows
 * while the tab is hidden, and syncs at once when it is shown again, comes back online or
 * regains focus. Returns a function that syncs now, for after a write.
 */
export function useOpenPlaySync({
  groupId,
  sessionId,
  isSessionActive,
  currentSessionStatus,
  router,
  setLocalPlayers,
  setLocalAttendance,
  setLocalGames,
  setCurrentSession,
}: {
  readonly groupId: string;
  readonly sessionId: string;
  readonly isSessionActive: boolean;
  readonly currentSessionStatus: SessionRecord["status"];
  readonly router: { refresh: () => void };
  readonly setLocalPlayers: Dispatch<SetStateAction<readonly PlayerRecord[]>>;
  readonly setLocalAttendance: Dispatch<SetStateAction<readonly AttendanceRecord[]>>;
  readonly setLocalGames: Dispatch<SetStateAction<readonly SessionGame[]>>;
  readonly setCurrentSession: Dispatch<SetStateAction<SessionRecord>>;
}): () => void {
  const stampRef = useRef<string>("");
  const syncTriggerRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    if (!isSessionActive) return;

    let isSubscribed = true;
    let inFlight = false;
    // Failed polls in a row; each one lengthens the wait (#292).
    let failures = 0;
    let timeoutId: ReturnType<typeof setTimeout> | null = null;
    const baseSyncUrl = `/api/groups/${encodeURIComponent(groupId)}/sessions/${encodeURIComponent(sessionId)}/open-play-sync`;

    const performSync = async () => {
      if (inFlight) return;
      inFlight = true;
      try {
        const stampParam = stampRef.current;
        const url = stampParam ? `${baseSyncUrl}?stamp=${encodeURIComponent(stampParam)}` : baseSyncUrl;
        const response = await fetch(url, { cache: "no-store" });
        if (!response.ok) {
          failures += 1;
          return;
        }
        const res = (await response.json()) as OpenPlaySyncResponse;
        failures = 0;
        if (!isSubscribed || !res.ok) return;
        if (res.unchanged || !res.data) {
          if (res.stamp) stampRef.current = res.stamp;
          return;
        }
        if (res.stamp) stampRef.current = res.stamp;

        const server = reviveSyncData(res.data);
        setLocalPlayers((prev) => mergeSyncedPlayers(server.players, prev));
        setLocalAttendance((prev) => mergeSyncedAttendance(server.attendance, prev));
        setLocalGames((prev) => mergeSyncedGames(server.games, prev));

        if (server.session.status === "completed" && currentSessionStatus === "active") {
          setCurrentSession(server.session);
          router.refresh();
        }
      } catch {
        // Offline or a bad response: wait longer before the next try. Focus and coming back
        // online still sync at once.
        failures += 1;
      } finally {
        inFlight = false;
      }
    };

    const scheduleNext = () => {
      if (!isSubscribed) return;
      if (timeoutId !== null) clearTimeout(timeoutId);
      timeoutId = setTimeout(() => {
        timeoutId = null;
        void performSync().finally(scheduleNext);
      }, getSessionPollDelay(typeof document !== "undefined" && document.hidden, Math.random, failures));
    };
    const syncNow = () => {
      if (timeoutId !== null) clearTimeout(timeoutId);
      timeoutId = null;
      void performSync().finally(scheduleNext);
    };
    syncTriggerRef.current = syncNow;
    scheduleNext();

    const handleVisibilityChange = () => {
      if (typeof document !== "undefined" && document.hidden) scheduleNext();
      else syncNow();
    };
    const handleOnline = () => {
      if (typeof document === "undefined" || !document.hidden) syncNow();
    };
    const handleFocus = () => {
      if (typeof document === "undefined" || !document.hidden) syncNow();
    };

    if (typeof document !== "undefined") {
      document.addEventListener("visibilitychange", handleVisibilityChange);
    }
    if (typeof window !== "undefined") {
      window.addEventListener("online", handleOnline);
      window.addEventListener("focus", handleFocus);
    }

    return () => {
      isSubscribed = false;
      if (timeoutId !== null) clearTimeout(timeoutId);
      if (syncTriggerRef.current === syncNow) syncTriggerRef.current = null;
      if (typeof document !== "undefined") {
        document.removeEventListener("visibilitychange", handleVisibilityChange);
      }
      if (typeof window !== "undefined") {
        window.removeEventListener("online", handleOnline);
        window.removeEventListener("focus", handleFocus);
      }
    };
    // The setters are stable; the dependencies are the same as before this effect moved here.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [groupId, sessionId, isSessionActive, router, currentSessionStatus]);

  return () => syncTriggerRef.current?.();
}
