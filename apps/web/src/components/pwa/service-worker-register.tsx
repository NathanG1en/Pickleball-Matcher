"use client";

import { useEffect } from "react";

/**
 * Registers the service worker in production so every visitor and PWA install
 * gets cache-first loading for static Next.js assets and icons, even without push enabled.
 */
export function ServiceWorkerRegister() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production") return;
    if (!("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => {
      // Non-fatal: app functions normally without a service worker.
    });
  }, []);

  return null;
}
