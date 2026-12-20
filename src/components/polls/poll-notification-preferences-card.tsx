"use client";

import React, { useEffect, useState } from "react";
import { BellOffIcon, LockIcon } from "@/components/ui/icons";
import { HomeScreenInstallSteps } from "@/components/notifications/device-push-card";
import type { DevicePushState } from "@/components/notifications/use-device-push";
import {
  DEFAULT_POLL_NOTIFICATION_PREFERENCES,
  type PollNotificationPreferences,
  type PollNotificationPreferenceSource,
} from "@/lib/polls/types";

const PREFERENCE_ITEMS: readonly {
  key: keyof PollNotificationPreferences;
  label: string;
  description: string;
  testId: string;
}[] = [
  {
    key: "notifyNewCourtProposals",
    label: "New courts",
    description: "When someone suggests a spot",
    testId: "pref-new-court-proposals",
  },
  {
    key: "notifyPollVotes",
    label: "Votes",
    description: "Vote updates & changes",
    testId: "pref-poll-votes",
  },
  {
    key: "notifyNewTimeProposals",
    label: "New times",
    description: "Alternate play time ideas",
    testId: "pref-new-time-proposals",
  },
];

export function PollNotificationPreferencesCard({
  push,
  groupId,
  pollId,
  scopeLabel,
}: {
  push: DevicePushState;
  groupId?: string;
  pollId?: string;
  scopeLabel?: string;
}) {
  const isScoped = Boolean(groupId || pollId);
  const [savingPrefs, setSavingPrefs] = useState(false);
  const [scopedPreferences, setScopedPreferences] = useState<PollNotificationPreferences | null>(
    null,
  );
  const [prefSource, setPrefSource] = useState<PollNotificationPreferenceSource>("default");
  const [hasOverride, setHasOverride] = useState(false);
  const [prefError, setPrefError] = useState<string | null>(null);

  useEffect(() => {
    if (!isScoped) return;
    let active = true;

    async function loadScopedPreferences() {
      try {
        const prefParams = new URLSearchParams();
        if (groupId) prefParams.set("groupId", groupId);
        if (pollId) prefParams.set("pollId", pollId);
        const res = await fetch(`/api/push/preferences?${prefParams.toString()}`);
        if (!res.ok) return;
        const scoped = (await res.json()) as {
          preferences?: PollNotificationPreferences;
          source?: PollNotificationPreferenceSource;
          hasOverride?: boolean;
        };
        if (active && scoped.preferences) {
          setScopedPreferences(scoped.preferences);
          setPrefSource(scoped.source ?? "default");
          setHasOverride(Boolean(scoped.hasOverride));
        }
      } catch {
        // Non-fatal preference check
      }
    }

    void loadScopedPreferences();
    return () => {
      active = false;
    };
  }, [isScoped, groupId, pollId]);

  const preferences =
    scopedPreferences ?? push.accountPreferences ?? DEFAULT_POLL_NOTIFICATION_PREFERENCES;
  const canEditAlerts = push.enabled;
  const displayedError = prefError ?? (isScoped ? push.errorMessage : null);

  async function handleTogglePreference(key: keyof PollNotificationPreferences) {
    if (savingPrefs || !canEditAlerts) return;
    setPrefError(null);
    const previous = preferences;
    const next: PollNotificationPreferences = {
      ...preferences,
      [key]: !preferences[key],
    };
    setScopedPreferences(next);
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
        setScopedPreferences(data.preferences);
        setPrefSource(data.source ?? prefSource);
        setHasOverride(Boolean(data.hasOverride));
      }
    } catch (error) {
      setScopedPreferences(previous);
      setPrefError(
        error instanceof Error ? error.message : "Could not save notification preferences.",
      );
    } finally {
      setSavingPrefs(false);
    }
  }

  async function handleResetOverride() {
    if (savingPrefs || !isScoped) return;
    setPrefError(null);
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
        setScopedPreferences(data.preferences);
        setPrefSource(data.source ?? "default");
        setHasOverride(Boolean(data.hasOverride));
      }
    } catch (error) {
      setPrefError(
        error instanceof Error ? error.message : "Could not reset notification override.",
      );
    } finally {
      setSavingPrefs(false);
    }
  }

  const targetGroupName = scopeLabel?.trim() || "this group";
  const scopeHeading = pollId
    ? "This Poll's Alerts"
    : groupId
      ? scopeLabel?.trim()
        ? `${scopeLabel.trim()} Alerts`
        : "Group Alerts"
      : "Default Alerts";

  const scopeSubtitle = pollId
    ? hasOverride
      ? `Custom for this poll (overrides ${targetGroupName})`
      : prefSource === "group"
        ? `Using ${targetGroupName} settings`
        : "Using default alerts"
    : groupId
      ? hasOverride
        ? `Custom for ${targetGroupName}`
        : "Using default alerts"
      : null;

  return (
    <section
      data-testid="manage-notifications-section"
      className={
        isScoped
          ? "space-y-3"
          : "rounded-2xl border-2 border-black bg-white p-4 space-y-3"
      }
    >
      <div className={`flex items-start justify-between gap-2${isScoped ? " pr-14" : ""}`}>
        <div className="min-w-0">
          <h3 className="font-display text-lg font-black uppercase text-black leading-tight">
            {scopeHeading}
          </h3>
          {canEditAlerts && (isScoped || scopeSubtitle) && (
            <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs font-semibold text-neutral-600">
              {isScoped && (
                <span className="inline-flex items-center gap-1.5 font-bold text-[#3f6212]">
                  <span
                    aria-hidden="true"
                    className="inline-block h-2 w-2 shrink-0 rounded-full bg-[#65a30d]"
                  />
                  <span>On for this device</span>
                </span>
              )}
              {isScoped && scopeSubtitle && <span aria-hidden="true">·</span>}
              {scopeSubtitle && <span>{scopeSubtitle}</span>}
            </p>
          )}
        </div>
        {isScoped && hasOverride && canEditAlerts && (
          <button
            type="button"
            disabled={savingPrefs}
            onClick={() => void handleResetOverride()}
            data-testid="reset-notification-override-button"
            className="shrink-0 text-xs font-black text-black underline decoration-2 underline-offset-2 hover:text-neutral-700 cursor-pointer disabled:opacity-50"
          >
            {pollId ? "Reset" : "Use default"}
          </button>
        )}
      </div>

      {!canEditAlerts ? (
        <div data-testid="notifications-off-notice" className="space-y-2.5">
          {!isScoped ? (
            <p className="text-xs font-semibold text-neutral-600">
              Turn on Push Notifications above to customize default alerts.
            </p>
          ) : push.showHomeScreenPill ? (
            <div className="space-y-2">
              <p className="text-xs font-semibold text-neutral-600">
                Add this app to your Home Screen to enable push notifications on this device.
              </p>
              <HomeScreenInstallSteps
                needsIOSInstall={push.needsIOSInstall}
                dataTestId={push.needsIOSInstall ? "ios-install-push-guide" : "platform-push-guide"}
              />
            </div>
          ) : push.otherPlatformWarning ? (
            <p className="text-xs font-semibold text-neutral-600">{push.otherPlatformWarning}</p>
          ) : (
            <div className="rounded-xl border-2 border-black bg-[#FFFDF7] p-3.5 space-y-3">
              <div className="flex items-start gap-2.5">
                <span
                  aria-hidden="true"
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border-2 border-black bg-neutral-200 text-neutral-600"
                >
                  <BellOffIcon className="h-4 w-4 stroke-[2.25]" />
                </span>
                <div className="min-w-0">
                  <p className="flex items-start gap-1.5 text-sm font-black text-black leading-tight">
                    <span
                      aria-hidden="true"
                      className="mt-1 inline-block h-2 w-2 shrink-0 rounded-full bg-[#E32929]"
                    />
                    <span>Notifications are off on this device</span>
                  </p>
                  <p className="mt-0.5 text-xs font-semibold text-neutral-600 leading-snug">
                    Turn them on to receive poll updates and confirmations.
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={push.busy}
                onClick={() => void push.handleEnable()}
                data-testid="enable-notifications-cta"
                className="w-full py-2.5 px-4 rounded-xl border-2 border-black bg-[#ccff00] hover:bg-[#b8eb00] text-sm font-black text-black shadow-[2px_2px_0px_0px_#000] active:translate-x-0.5 active:translate-y-0.5 transition-[transform,background-color,box-shadow] cursor-pointer disabled:opacity-50"
              >
                {push.busy ? "Enabling..." : "Enable notifications"}
              </button>
            </div>
          )}
          {displayedError && (
            <p role="alert" className="text-xs font-bold text-red-700">
              {displayedError}
            </p>
          )}
        </div>
      ) : (
        <>
          <div className="divide-y divide-neutral-200">
            {PREFERENCE_ITEMS.map((item) => {
              const checked = preferences[item.key];
              return (
                <div
                  key={item.key}
                  className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-black text-black leading-tight">{item.label}</p>
                    <p className="text-xs font-medium text-neutral-500 leading-snug">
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

          {prefError && (
            <p role="alert" className="text-xs font-bold text-red-700">
              {prefError}
            </p>
          )}

          <p className="flex items-center gap-1.5 border-t border-neutral-200 pt-2.5 text-xs font-semibold text-neutral-500">
            <LockIcon className="h-3.5 w-3.5 shrink-0 stroke-[2.25]" />
            <span>Final court confirmations are always sent.</span>
          </p>
        </>
      )}
    </section>
  );
}
