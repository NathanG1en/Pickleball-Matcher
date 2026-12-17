"use client";

import { useEffect, useRef } from "react";
import { checkSessionAndRedirectIfSignedOut } from "@/lib/auth/client-session-guard";

const MIN_CHECK_INTERVAL_MS = 30_000;

export function SessionGuard() {
  const lastCheckedAtRef = useRef<number>(0);

  useEffect(() => {
    lastCheckedAtRef.current = Date.now();
    const runCheck = (force = false) => {
      const now = Date.now();
      if (!force && now - lastCheckedAtRef.current < MIN_CHECK_INTERVAL_MS) {
        return;
      }
      lastCheckedAtRef.current = now;
      void checkSessionAndRedirectIfSignedOut();
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        runCheck(false);
      }
    };

    const handleFocus = () => {
      runCheck(false);
    };

    const handlePageShow = (event: PageTransitionEvent) => {
      if (event.persisted) {
        runCheck(true);
      }
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);
    window.addEventListener("focus", handleFocus);
    window.addEventListener("pageshow", handlePageShow);

    return () => {
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      window.removeEventListener("focus", handleFocus);
      window.removeEventListener("pageshow", handlePageShow);
    };
  }, []);

  return null;
}
