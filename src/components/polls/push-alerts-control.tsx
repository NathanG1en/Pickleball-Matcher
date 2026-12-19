"use client";

import React, { useEffect, useState, useSyncExternalStore } from "react";
import {
  DEFAULT_POLL_NOTIFICATION_PREFERENCES,
  type PollNotificationPreferences,
  type PollNotificationPreferenceSource,
} from "@/lib/polls/types";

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

export function PushAlertsControl({
  initialEnabled = false,
  variant = "settings",
  groupId,
  pollId,
  scopeLabel,
}: {
  initialEnabled?: boolean;
  variant?: "settings" | "prompt";
  groupId?: string;
  pollId?: string;
  scopeLabel?: string;
}) {
  const mounted = useSyncExternalStore(emptySubscribe, () => true, () => false);
  const [enabled, setEnabled] = useState(initialEnabled);
  const [synced, setSynced] = useState(false);
  const [justEnabled, setJustEnabled] = useState(false);
  const [otherDeviceCount, setOtherDeviceCount] = useState(0);
  const [vapidPublicKey, setVapidPublicKey] = useState<string | null>(
    process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? null,
  );
  const [busy, setBusy] = useState(false);
  const [savingPrefs, setSavingPrefs] = useState(false);
  const [preferences, setPreferences] = useState<PollNotificationPreferences>(
    DEFAULT_POLL_NOTIFICATION_PREFERENCES,
  );
  const [prefSource, setPrefSource] = useState<PollNotificationPreferenceSource>("default");
  const [hasOverride, setHasOverride] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const isScoped = Boolean(groupId || pollId);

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

  useEffect(() => {
    if (!mounted) return;
    let active = true;

    async function syncSubscriptionState() {
      try {
        const prefParams = new URLSearchParams();
        if (groupId) prefParams.set("groupId", groupId);
        if (pollId) prefParams.set("pollId", pollId);

        const [subRes, scopedPrefRes] = await Promise.all([
          fetch("/api/push/subscriptions"),
          isScoped ? fetch(`/api/push/preferences?${prefParams.toString()}`) : Promise.resolve(null),
        ]);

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

        if (scopedPrefRes && scopedPrefRes.ok) {
          const scoped = (await scopedPrefRes.json()) as {
            preferences?: PollNotificationPreferences;
            source?: PollNotificationPreferenceSource;
            hasOverride?: boolean;
          };
          if (active && scoped.preferences) {
            setPreferences(scoped.preferences);
            setPrefSource(scoped.source ?? "default");
            setHasOverride(Boolean(scoped.hasOverride));
          }
        } else if (data.preferences) {
          setPreferences(data.preferences);
          setPrefSource("global");
          setHasOverride(false);
        }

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
  }, [mounted, browserSupported, groupId, pollId, isScoped]);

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

  async function handleTogglePreference(key: keyof PollNotificationPreferences) {
    if (savingPrefs) return;
    setErrorMessage(null);
    const previous = preferences;
    const next: PollNotificationPreferences = {
      ...preferences,
      [key]: !preferences[key],
    };
    setPreferences(next);
    setSavingPrefs(true);
    try {
      const response = await fetch("/api/push/preferences", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...next,
          ...(groupId ? { groupId } : {}),
          ...(pollId ? { pollId } : {}),
        }),
      });
      if (!response.ok) {
        const payload = (await response.json().catch(() => ({}))) as { error?: string };
        throw new Error(payload.error || "Could not save notification preferences.");
      }
      const data = (await response.json()) as {
        preferences?: PollNotificationPreferences;
        source?: PollNotificationPreferenceSource;
        hasOverride?: boolean;
      };
      if (data.preferences) {
        setPreferences(data.preferences);
        setPrefSource(data.source ?? prefSource);
        setHasOverride(Boolean(data.hasOverride));
      }
    } catch (error) {
      setPreferences(previous);
      setErrorMessage(
        error instanceof Error ? error.message : "Could not save notification preferences.",
      );
    } finally {
      setSavingPrefs(false);
    }
  }

  async function handleResetOverride() {
    if (savingPrefs || !isScoped) return;
    setErrorMessage(null);
    setSavingPrefs(true);
    try {
      const params = new URLSearchParams();
      if (pollId) params.set("pollId", pollId);
      if (groupId) params.set("groupId", groupId);
      const response = await fetch(`/api/push/preferences?${params.toString()}`, {
        method: "DELETE",
      });
      if (!response.ok) {
        const payload = (await response.json().catch(() => ({}))) as { error?: string };
        throw new Error(payload.error || "Could not reset notification override.");
      }
      const data = (await response.json()) as {
        preferences?: PollNotificationPreferences;
        source?: PollNotificationPreferenceSource;
        hasOverride?: boolean;
      };
      if (data.preferences) {
        setPreferences(data.preferences);
        setPrefSource(data.source ?? "default");
        setHasOverride(Boolean(data.hasOverride));
      }
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : "Could not reset notification override.",
      );
    } finally {
      setSavingPrefs(false);
    }
  }

  // Lightweight prompt variant: only shown when alerts aren't enabled yet on this device
  if (variant === "prompt") {
    if (!synced || (enabled && !justEnabled)) {
      return null;
    }

    return (
      <div
        data-testid="push-alerts-prompt"
        className="rounded-xl border-2 border-black bg-[#FFFDF7] px-3.5 py-2.5 space-y-1.5"
      >
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs font-black text-black leading-tight">Court alerts</p>
            <p className="text-xs font-medium text-neutral-600 leading-snug">
              {enabled
                ? "On for this device. Manage in Profile → Settings."
                : platformHelpText ?? "Get notified when polls open or a court is confirmed."}
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={enabled}
            aria-label="Enable court alerts"
            disabled={busy || needsIOSInstall || enabled}
            onClick={handleToggle}
            data-testid="enable-court-alerts-button"
            className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border-2 border-black transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
              enabled ? "bg-[#ccff00]" : "bg-neutral-200 hover:bg-neutral-300"
            }`}
          >
            <span
              aria-hidden="true"
              className={`inline-block h-4 w-4 rounded-full bg-black transition-transform ${
                enabled ? "translate-x-5" : "translate-x-0.5"
              }`}
            />
          </button>
        </div>

        {errorMessage && (
          <p role="alert" className="text-xs font-bold text-red-700">
            {errorMessage}
          </p>
        )}
      </div>
    );
  }

  // User Settings variant
  const subtitle = enabled
    ? "On for this device."
    : otherDeviceCount > 0
      ? otherDeviceCount === 1
        ? "On for 1 other device. Turn on here too."
        : `On for ${otherDeviceCount} other devices. Turn on here too.`
      : "Get notified when polls open or courts are confirmed.";

  const preferenceItems: readonly {
    key: keyof PollNotificationPreferences;
    label: string;
    description: string;
    testId: string;
  }[] = [
    {
      key: "notifyNewCourtProposals",
      label: "New court proposals",
      description: "When someone suggests another court.",
      testId: "pref-new-court-proposals",
    },
    {
      key: "notifyPollVotes",
      label: "Votes on the poll",
      description: "When someone votes or updates their response.",
      testId: "pref-poll-votes",
    },
    {
      key: "notifyNewTimeProposals",
      label: "New times proposed",
      description: "When someone suggests an alternate play time.",
      testId: "pref-new-time-proposals",
    },
  ];

  const targetGroupName = scopeLabel?.trim() || "this group";
  const scopeHeading = pollId
    ? "This Poll's Notifications"
    : groupId
      ? scopeLabel?.trim()
        ? `${scopeLabel.trim()} Notifications`
        : "Group Notifications"
      : "Global Notification Defaults";

  const scopeSubtitle = pollId
    ? hasOverride
      ? `Only affects this poll (overrides ${targetGroupName} & global defaults).`
      : prefSource === "group"
        ? `Using ${targetGroupName} settings. Changes here only affect this poll.`
        : "Using global defaults. Changes here only affect this poll."
    : groupId
      ? hasOverride
        ? `Only affects ${targetGroupName} (overrides global defaults).`
        : `Using global defaults. Changes here only affect ${targetGroupName}.`
      : "Default poll activity alerts across all your groups.";

  const deviceAlertsCard = (
    <section
      data-testid="push-alerts-control"
      className="rounded-2xl border-2 border-black bg-white p-4 space-y-3"
    >
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h3 className="text-sm font-black uppercase tracking-wider text-black">
            Court Alerts
          </h3>
          <p className="mt-0.5 text-xs font-medium text-neutral-600">
            {subtitle}
          </p>
        </div>

        <button
          type="button"
          role="switch"
          aria-checked={enabled}
          aria-label="Court alerts on this device"
          disabled={busy || (!enabled && needsIOSInstall)}
          onClick={handleToggle}
          data-testid={enabled ? "disable-court-alerts-button" : "enable-court-alerts-button"}
          className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full border-2 border-black transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
            enabled ? "bg-[#ccff00]" : "bg-neutral-200 hover:bg-neutral-300"
          }`}
        >
          <span
            aria-hidden="true"
            className={`inline-block h-5 w-5 rounded-full bg-black transition-transform ${
              enabled ? "translate-x-5" : "translate-x-0.5"
            }`}
          />
        </button>
      </div>

      {platformHelpText && (
        <p
          data-testid={needsIOSInstall ? "ios-install-push-guide" : "platform-push-guide"}
          className="rounded-xl border-2 border-black bg-[#fef9c3] px-3 py-2 text-xs font-bold text-black"
        >
          {platformHelpText}
        </p>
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

  const preferencesCard = (
    <section
      data-testid="manage-notifications-section"
      className="rounded-2xl border-2 border-black bg-white p-4 space-y-3"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="text-sm font-black uppercase tracking-wider text-black">
            {scopeHeading}
          </h3>
          <p className="mt-0.5 text-xs font-medium text-neutral-600">
            {scopeSubtitle}
          </p>
        </div>
        {isScoped && hasOverride && (
          <button
            type="button"
            disabled={savingPrefs}
            onClick={() => void handleResetOverride()}
            data-testid="reset-notification-override-button"
            className="shrink-0 text-xs font-black text-black underline decoration-2 underline-offset-2 hover:text-neutral-700 cursor-pointer disabled:opacity-50"
          >
            {pollId ? "Reset to default" : "Use global"}
          </button>
        )}
      </div>

      <div className="divide-y divide-neutral-200">
        {preferenceItems.map((item) => {
          const checked = preferences[item.key];
          return (
            <div
              key={item.key}
              className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0"
            >
              <div className="min-w-0">
                <p className="text-sm font-bold text-black leading-tight">{item.label}</p>
                <p className="text-xs font-medium text-neutral-600 leading-snug">
                  {item.description}
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={checked}
                aria-label={item.label}
                disabled={savingPrefs}
                onClick={() => void handleTogglePreference(item.key)}
                data-testid={item.testId}
                className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border-2 border-black transition-colors cursor-pointer disabled:opacity-50 ${
                  checked ? "bg-[#ccff00]" : "bg-neutral-200 hover:bg-neutral-300"
                }`}
              >
                <span
                  aria-hidden="true"
                  className={`inline-block h-4 w-4 rounded-full bg-black transition-transform ${
                    checked ? "translate-x-5" : "translate-x-0.5"
                  }`}
                />
              </button>
            </div>
          );
        })}
      </div>

      <p className="border-t border-neutral-200 pt-2.5 text-xs font-bold text-neutral-600">
        Final court confirmations are always sent.
      </p>
    </section>
  );

  return (
    <div className="space-y-4">
      {isScoped ? (
        <>
          {preferencesCard}
          {deviceAlertsCard}
        </>
      ) : (
        <>
          {deviceAlertsCard}
          {preferencesCard}
        </>
      )}
    </div>
  );
}
