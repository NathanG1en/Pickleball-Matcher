"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { ACTIVE_SESSION_POLL_INTERVAL_MS, getSessionPollDelay } from "@/lib/sessions/adaptive-polling";

export const LIVE_SESSION_POLL_MS = ACTIVE_SESSION_POLL_INTERVAL_MS;

/**
 * Keeps a watching device in step with a live session. It polls every two
 * seconds in the foreground and about every twenty seconds in a background tab
 * via a GET Route Handler outside Next.js's sequential Server Action queue, and asks the router for fresh server data
 * only when the stamp differs from what is on screen. It also checks straight
 * away when the tab becomes visible, the window regains focus, or the device
 * comes back online, so a phone pulled out of a pocket catches up immediately.
 */
export function useLiveSessionSync({
  enabled,
  groupId,
  sessionId,
  stamp,
}: {
  enabled: boolean;
  groupId: string;
  sessionId: string;
  stamp: string;
}) {
  const router = useRouter();
  const stampRef = useRef(stamp);
  const refreshRequestedForRef = useRef<string | null>(null);

  useEffect(() => {
    stampRef.current = stamp;
    refreshRequestedForRef.current = null;
  }, [stamp]);

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    let inFlight = false;
    let timeoutId: ReturnType<typeof setTimeout> | null = null;
    const pollUrl = `/api/groups/${encodeURIComponent(groupId)}/sessions/${encodeURIComponent(sessionId)}/live-stamp`;

    const check = async () => {
      if (inFlight) return;
      inFlight = true;
      try {
        const response = await fetch(pollUrl, { cache: "no-store" });
        if (!response.ok) return;
        const result = (await response.json()) as { ok: boolean; data?: { stamp: string } };
        if (cancelled || !result.ok || !result.data) return;
        const serverStamp = result.data.stamp;
        // Ask for a refresh once per new server state, not on every tick while it loads.
        if (serverStamp !== stampRef.current && refreshRequestedForRef.current !== serverStamp) {
          refreshRequestedForRef.current = serverStamp;
          router.refresh();
        }
      } catch {
        // Background checks fail quietly; the next tick or focus retries.
      } finally {
        inFlight = false;
      }
    };

    const scheduleNext = () => {
      if (cancelled) return;
      if (timeoutId !== null) clearTimeout(timeoutId);
      timeoutId = setTimeout(() => {
        timeoutId = null;
        void check().finally(scheduleNext);
      }, getSessionPollDelay(typeof document !== "undefined" && document.hidden));
    };
    const checkNow = () => {
      if (timeoutId !== null) clearTimeout(timeoutId);
      timeoutId = null;
      void check().finally(scheduleNext);
    };
    scheduleNext();
    const onVisible = () => {
      if (document.hidden) scheduleNext();
      else checkNow();
    };
    const onWake = () => {
      if (!document.hidden) checkNow();
    };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", onWake);
    window.addEventListener("online", onWake);

    return () => {
      cancelled = true;
      if (timeoutId !== null) clearTimeout(timeoutId);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", onWake);
      window.removeEventListener("online", onWake);
    };
  }, [enabled, groupId, sessionId, router]);
}
