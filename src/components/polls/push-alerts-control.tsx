"use client";

import React, { useEffect, useState, useSyncExternalStore } from "react";

const emptySubscribe = () => () => {};

function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = window.atob(base64);
  const buffer = new ArrayBuffer(rawData.length);
  const outputArray = new Uint8Array(buffer);
  for (let i = 0; i < rawData.length; i += 1) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

function getIsStandalone(): boolean {
  if (typeof window === "undefined") return false;
  if (typeof window.matchMedia === "function" && window.matchMedia("(display-mode: standalone)").matches) {
    return true;
  }
  return (window.navigator as unknown as { standalone?: boolean })?.standalone === true;
}

function getIsIOS(): boolean {
  if (typeof window === "undefined") return false;
  const ua = window.navigator?.userAgent?.toLowerCase() ?? "";
  return /iphone|ipad|ipod/.test(ua);
}

export function PushAlertsControl({
  initialEnabled = false,
  compact = false,
}: {
  initialEnabled?: boolean;
  compact?: boolean;
}) {
  const mounted = useSyncExternalStore(emptySubscribe, () => true, () => false);
  const [enabled, setEnabled] = useState(initialEnabled);
  const [vapidPublicKey, setVapidPublicKey] = useState<string | null>(
    process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? null,
  );
  const [busy, setBusy] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const isIOS = mounted ? getIsIOS() : false;
  const isStandalone = mounted ? getIsStandalone() : false;
  const needsIOSInstall = isIOS && !isStandalone;
  const browserSupported =
    mounted &&
    typeof window !== "undefined" &&
    "serviceWorker" in navigator &&
    "PushManager" in window &&
    "Notification" in window;

  useEffect(() => {
    if (!mounted) return;
    let active = true;
    fetch("/api/push/subscriptions")
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { enabled?: boolean; vapidPublicKey?: string | null } | null) => {
        if (!active || !data) return;
        if (typeof data.enabled === "boolean") setEnabled(data.enabled);
        if (data.vapidPublicKey) setVapidPublicKey(data.vapidPublicKey);
      })
      .catch(() => {
        // Non-fatal status check
      });
    return () => {
      active = false;
    };
  }, [mounted]);

  async function handleEnable() {
    setErrorMessage(null);
    setStatusMessage(null);

    if (needsIOSInstall) {
      setErrorMessage("Add Pickleball Matchmaker to your iPhone Home Screen first to enable court alerts.");
      return;
    }
    if (!browserSupported) {
      setErrorMessage("Push alerts are not supported in this browser.");
      return;
    }
    if (!vapidPublicKey) {
      setErrorMessage("Push alerts are not configured on this server yet.");
      return;
    }

    setBusy(true);
    try {
      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        setErrorMessage("Notification permission was not granted.");
        return;
      }

      const registration = await navigator.serviceWorker.register("/sw.js", { scope: "/" });
      await navigator.serviceWorker.ready;

      let subscription = await registration.pushManager.getSubscription();
      if (!subscription) {
        subscription = await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(vapidPublicKey),
        });
      }

      const json = subscription.toJSON();
      if (!json.endpoint || !json.keys?.p256dh || !json.keys?.auth) {
        throw new Error("Browser returned an incomplete push subscription.");
      }

      const response = await fetch("/api/push/subscriptions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          endpoint: json.endpoint,
          keys: {
            p256dh: json.keys.p256dh,
            auth: json.keys.auth,
          },
          deviceLabel: isIOS ? "iPhone Home Screen" : undefined,
        }),
      });

      if (!response.ok) {
        const payload = (await response.json().catch(() => ({}))) as { error?: string };
        throw new Error(payload.error || "Could not save alert settings.");
      }

      setEnabled(true);
      setStatusMessage("Court alerts enabled on this device.");
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "Could not enable court alerts.");
    } finally {
      setBusy(false);
    }
  }

  async function handleDisable() {
    setErrorMessage(null);
    setStatusMessage(null);
    setBusy(true);

    try {
      let endpoint: string | undefined;
      if (browserSupported) {
        const registration = await navigator.serviceWorker.getRegistration("/");
        const subscription = await registration?.pushManager.getSubscription();
        if (subscription) {
          endpoint = subscription.endpoint;
          await subscription.unsubscribe();
        }
      }

      const response = await fetch("/api/push/subscriptions", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(endpoint ? { endpoint } : {}),
      });
      if (!response.ok) {
        const payload = (await response.json().catch(() => ({}))) as { error?: string };
        throw new Error(payload.error || "Could not turn off court alerts.");
      }

      setEnabled(false);
      setStatusMessage("Court alerts turned off for this device.");
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "Could not turn off court alerts.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section
      data-testid="push-alerts-control"
      className={
        compact
          ? "rounded-xl border-2 border-black bg-white p-3.5 space-y-2.5"
          : "rounded-2xl border-[3px] border-black bg-[#FFFDF7] p-4 space-y-2.5"
      }
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h2
            className={
              compact
                ? "font-display text-sm font-black uppercase text-black"
                : "font-display text-lg font-black uppercase text-black"
            }
          >
            Court Alerts
          </h2>
          <p className="text-xs font-bold text-neutral-700">
            {enabled
              ? "You'll get push alerts when a court poll opens or the venue is confirmed."
              : "Get notified when a host posts a court poll or confirms where to play."}
          </p>
        </div>

        {enabled ? (
          <button
            type="button"
            disabled={busy}
            onClick={handleDisable}
            data-testid="disable-court-alerts-button"
            className="px-3.5 py-2 rounded-xl border-2 border-black bg-white hover:bg-neutral-100 text-black text-sm font-bold shadow-[2px_2px_0px_0px_#000] active:translate-x-0.5 active:translate-y-0.5 transition-all cursor-pointer disabled:opacity-50"
          >
            {busy ? "Updating..." : "Turn alerts off"}
          </button>
        ) : (
          <button
            type="button"
            disabled={busy || needsIOSInstall}
            onClick={handleEnable}
            data-testid="enable-court-alerts-button"
            className="px-3.5 py-2 rounded-xl border-2 border-black bg-white hover:bg-[#fef08a] text-black text-sm font-bold shadow-[2px_2px_0px_0px_#000] active:translate-x-0.5 active:translate-y-0.5 transition-all cursor-pointer disabled:opacity-50"
          >
            {busy ? "Enabling..." : "Enable court alerts"}
          </button>
        )}
      </div>

      {needsIOSInstall && (
        <div
          data-testid="ios-install-push-guide"
          className="rounded-xl border-2 border-black bg-[#fef08a] p-3 text-xs font-bold text-black space-y-1"
        >
          <p className="font-black">iPhone &amp; iPad require Home Screen installation for push alerts:</p>
          <p>1. Tap the Share icon in Safari, then choose &quot;Add to Home Screen&quot;.</p>
          <p>2. Open Pickleball Matchmaker from your Home Screen and tap &quot;Enable court alerts&quot;.</p>
        </div>
      )}

      {statusMessage && (
        <p role="status" className="text-xs font-bold text-[#3f6212]">
          {statusMessage}
        </p>
      )}
      {errorMessage && (
        <p role="alert" className="text-xs font-bold text-red-700">
          {errorMessage}
        </p>
      )}
    </section>
  );
}
