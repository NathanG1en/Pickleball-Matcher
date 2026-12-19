"use client";

import React from "react";
import { DevicePushCard } from "@/components/notifications/device-push-card";
import { useDevicePush } from "@/components/notifications/use-device-push";
import { PollNotificationPreferencesCard } from "./poll-notification-preferences-card";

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
  const push = useDevicePush(initialEnabled);
  const isScoped = Boolean(groupId || pollId);

  // Lightweight prompt variant: only shown when alerts aren't enabled yet on this device
  if (variant === "prompt") {
    if (!push.synced || (push.enabled && !push.justEnabled)) {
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
              {push.enabled
                ? "On for this device. Manage in Profile → Settings."
                : push.platformHelpText ?? "Get notified when polls open or a court is confirmed."}
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={push.enabled}
            aria-label="Enable court alerts"
            disabled={push.busy || push.needsIOSInstall || push.enabled}
            onClick={push.handleToggle}
            data-testid="enable-court-alerts-button"
            className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border-2 border-black transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
              push.enabled ? "bg-[#ccff00]" : "bg-neutral-200 hover:bg-neutral-300"
            }`}
          >
            <span
              aria-hidden="true"
              className={`inline-block h-4 w-4 rounded-full bg-black transition-transform ${
                push.enabled ? "translate-x-5" : "translate-x-0.5"
              }`}
            />
          </button>
        </div>

        {push.errorMessage && (
          <p role="alert" className="text-xs font-bold text-red-700">
            {push.errorMessage}
          </p>
        )}
      </div>
    );
  }

  if (isScoped) {
    return (
      <div className="space-y-4">
        <PollNotificationPreferencesCard
          push={push}
          groupId={groupId}
          pollId={pollId}
          scopeLabel={scopeLabel}
        />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <DevicePushCard push={push} />
      <PollNotificationPreferencesCard
        push={push}
        groupId={groupId}
        pollId={pollId}
        scopeLabel={scopeLabel}
      />
    </div>
  );
}
