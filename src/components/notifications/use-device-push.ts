"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import type { PollNotificationPreferences } from "@/lib/polls/types";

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

function getIsAndroid(): boolean {
  if (typeof window === "undefined") return false;
  const ua = window.navigator?.userAgent?.toLowerCase() ?? "";
  return /android/.test(ua);
}

export interface DevicePushState {
  readonly enabled: boolean;
  readonly synced: boolean;
  readonly justEnabled: boolean;
  readonly otherDeviceCount: number;
  readonly busy: boolean;
  readonly needsIOSInstall: boolean;
  readonly showHomeScreenPill: boolean;
  readonly platformHelpText: string | null;
  readonly otherPlatformWarning: string | null;
  readonly statusMessage: string | null;
  readonly errorMessage: string | null;
  readonly accountPreferences: PollNotificationPreferences | null;
  readonly handleEnable: () => Promise<void>;
  readonly handleDisable: () => Promise<void>;
  readonly handleToggle: () => void;
}

export function useDevicePush(initialEnabled = false): DevicePushState {
  const mounted = useSyncExternalStore(emptySubscribe, () => true, () => false);
  const [enabled, setEnabled] = useState(initialEnabled);
  const [synced, setSynced] = useState(false);
  const [justEnabled, setJustEnabled] = useState(false);
  const [otherDeviceCount, setOtherDeviceCount] = useState(0);
  const [vapidPublicKey, setVapidPublicKey] = useState<string | null>(
    process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? null,
  );
  const [busy, setBusy] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [accountPreferences, setAccountPreferences] = useState<PollNotificationPreferences | null>(
    null,
  );

  const isIOS = mounted ? getIsIOS() : false;
  const isAndroid = mounted ? getIsAndroid() : false;
  const isStandalone = mounted ? getIsStandalone() : false;
  const needsIOSInstall = isIOS && !isStandalone;
  const showAndroidTip = isAndroid && !isStandalone;
  const browserSupported =
    mounted &&
    typeof window !== "undefined" &&
    "serviceWorker" in navigator &&
    "PushManager" in window &&
    "Notification" in window;
  const permissionDenied =
    browserSupported && typeof Notification !== "undefined" && Notification.permission === "denied";

  const platformHelpText = needsIOSInstall
    ? "iPhone/iPad: Share → Add to Home Screen, then reopen."
    : !browserSupported && mounted
      ? isAndroid
        ? "Android: open in Chrome to enable alerts."
        : "Push alerts aren't supported in this browser."
      : permissionDenied
        ? isAndroid
          ? "Blocked in Chrome: tap the address bar icon → Permissions → Notifications."
          : isIOS
            ? "Blocked: turn on in iPhone Settings → Notifications."
            : "Blocked: allow notifications in your browser's site settings."
        : showAndroidTip && !enabled
          ? "Android: works in Chrome, or tap ⋮ → Add to Home screen."
          : null;

  const showHomeScreenPill = needsIOSInstall || (showAndroidTip && !enabled);
  const otherPlatformWarning =
    !showHomeScreenPill && platformHelpText ? platformHelpText : null;

  useEffect(() => {
    if (!mounted) return;
    let active = true;

    async function syncSubscriptionState() {
      try {
        const subRes = await fetch("/api/push/subscriptions");
        if (!subRes.ok) return;
        const data = (await subRes.json()) as {
          enabled?: boolean;
          subscriptionCount?: number;
          endpoints?: unknown;
          vapidPublicKey?: string | null;
          preferences?: PollNotificationPreferences;
        } | null;
        if (!active || !data) return;

        if (data.vapidPublicKey) setVapidPublicKey(data.vapidPublicKey);
        if (data.preferences) setAccountPreferences(data.preferences);

        const accountEndpoints = Array.isArray(data.endpoints)
          ? data.endpoints.filter((ep): ep is string => typeof ep === "string")
          : [];

        let localEndpoint: string | null = null;
        if (browserSupported) {
          try {
            const registration = await navigator.serviceWorker.getRegistration("/");
            const subscription = await registration?.pushManager.getSubscription();
            localEndpoint = subscription?.endpoint ?? null;
          } catch {
            localEndpoint = null;
          }
        }

        if (!active) return;

        const thisDeviceEnabled = Boolean(
          browserSupported && localEndpoint && accountEndpoints.includes(localEndpoint),
        );
        const others = localEndpoint
          ? accountEndpoints.filter((ep) => ep !== localEndpoint).length
          : accountEndpoints.length;

        setEnabled(thisDeviceEnabled);
        setOtherDeviceCount(others);
      } catch {
        // Non-fatal status check
      } finally {
        if (active) setSynced(true);
      }
    }

    void syncSubscriptionState();

    return () => {
      active = false;
    };
  }, [mounted, browserSupported]);

  async function handleEnable() {
    setErrorMessage(null);
    setStatusMessage(null);

    if (needsIOSInstall) {
      setErrorMessage("iPhone/iPad: Share → Add to Home Screen, then reopen.");
      return;
    }
    if (!browserSupported) {
      setErrorMessage(
        isAndroid
          ? "Android: open in Chrome to enable push alerts."
          : "Push alerts aren't supported in this browser.",
      );
      return;
    }
    if (!vapidPublicKey) {
      setErrorMessage("Push alerts aren't configured on this server yet.");
      return;
    }

    setBusy(true);
    try {
      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        setErrorMessage(
          isAndroid
            ? "Blocked in Chrome: tap the address bar icon → Permissions → Notifications."
            : isIOS
              ? "Blocked: turn on in iPhone Settings → Notifications."
              : "Notification permission was blocked.",
        );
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
      setJustEnabled(true);
      setStatusMessage("Alerts on for this device.");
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
      setJustEnabled(false);
      if (!endpoint) setOtherDeviceCount(0);
      setStatusMessage("Alerts off for this device.");
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "Could not turn off court alerts.");
    } finally {
      setBusy(false);
    }
  }

  function handleToggle() {
    if (busy) return;
    if (enabled) {
      void handleDisable();
    } else {
      void handleEnable();
    }
  }

  return {
    enabled,
    synced,
    justEnabled,
    otherDeviceCount,
    busy,
    needsIOSInstall,
    showHomeScreenPill,
    platformHelpText,
    otherPlatformWarning,
    statusMessage,
    errorMessage,
    accountPreferences,
    handleEnable,
    handleDisable,
    handleToggle,
  };
}
