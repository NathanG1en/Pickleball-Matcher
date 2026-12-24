"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ACTIVE_SESSION_POLL_INTERVAL_MS, getSessionPollDelay } from "@/lib/sessions/adaptive-polling";
import { buildSessionLiveStamp, liveStampDigest } from "@/lib/sessions/live-stamp";
import {
  liveSessionPollStep,
  type LiveSessionSnapshot,
  type LiveStampPollResult,
} from "@/lib/sessions/live-session-snapshot";

export const LIVE_SESSION_POLL_MS = ACTIVE_SESSION_POLL_INTERVAL_MS;

/**
 * Keeps a watching device in step with a live session. It polls every two
 * seconds in the foreground and about every twenty seconds in a background tab
 * via a GET Route Handler outside Next.js's sequential Server Action queue. It
 * also checks straight away when the tab becomes visible, the window regains
 * focus, or the device comes back online, so a phone pulled out of a pocket
 * catches up immediately.
 *
 * Returns the session, roster, attendance and started rounds to show: the
 * server render's, until a poll finds the stamp changed and sends the new ones,
 * which are applied in place (#233). A newer server render (after a write here)
 * replaces them again. The page refreshes only when the session ends, to load the
 * completed view's data, or if a poll reports a change without a snapshot.
 */
export function useLiveSessionSync({
  enabled,
  groupId,
  server,
}: {
  /** Whether this viewer follows the session; polling runs only while it is active. */
  enabled: boolean;
  groupId: string;
  /** What the server render provided. */
  server: LiveSessionSnapshot;
}): LiveSessionSnapshot {
  const router = useRouter();
  const sessionId = server.session.id;

  // The render's values, swapped for a poll's snapshot until the next render brings new ones.
  const [prevServer, setPrevServer] = useState(server);
  const [snapshot, setSnapshot] = useState(server);
  if (
    server.session !== prevServer.session ||
    server.players !== prevServer.players ||
    server.attendance !== prevServer.attendance ||
    server.startedRounds !== prevServer.startedRounds
  ) {
    setPrevServer(server);
    setSnapshot(server);
  }

  const stamp = useMemo(
    () => buildSessionLiveStamp(snapshot.session, snapshot.startedRounds),
    [snapshot.session, snapshot.startedRounds],
  );
  const stampRef = useRef(stamp);
  const refreshRequestedForRef = useRef<string | null>(null);
  const statusRef = useRef(snapshot.session.status);

  useEffect(() => {
    stampRef.current = stamp;
    refreshRequestedForRef.current = null;
  }, [stamp]);
  useEffect(() => {
    statusRef.current = snapshot.session.status;
  }, [snapshot.session.status]);

  const polling = enabled && snapshot.session.status === "active";
  useEffect(() => {
    if (!polling) return;
    let cancelled = false;
    let inFlight = false;
    // Failed polls in a row; each one lengthens the wait (#292).
    let failures = 0;
    let timeoutId: ReturnType<typeof setTimeout> | null = null;
    const pollUrl = `/api/groups/${encodeURIComponent(groupId)}/sessions/${encodeURIComponent(sessionId)}/live-stamp`;

    const check = async () => {
      if (inFlight) return;
      inFlight = true;
      try {
        const response = await fetch(`${pollUrl}?stamp=${encodeURIComponent(liveStampDigest(stampRef.current))}`, { cache: "no-store" });
        if (!response.ok) {
          failures += 1;
          return;
        }
        const result = (await response.json()) as { ok: boolean; data?: LiveStampPollResult };
        failures = 0;
        if (cancelled || !result.ok || !result.data) return;
        const serverStamp = result.data.stamp;
        const step = liveSessionPollStep({ stamp: stampRef.current, status: statusRef.current }, result.data);
        if (step.kind === "apply") {
          stampRef.current = serverStamp;
          setSnapshot(step.snapshot);
          // The completed view also shows data the snapshot doesn't carry; load it once.
          if (step.refresh) router.refresh();
        } else if (step.kind === "refresh" && refreshRequestedForRef.current !== serverStamp) {
          // Ask for a refresh once per new server state, not on every tick while it loads.
          refreshRequestedForRef.current = serverStamp;
          router.refresh();
        }
      } catch {
        // Offline or a bad response: wait longer before the next try. Focus and coming back
        // online still check at once.
        failures += 1;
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
      }, getSessionPollDelay(typeof document !== "undefined" && document.hidden, Math.random, failures));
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
  }, [polling, groupId, sessionId, router]);

  return snapshot;
}
