"use client";

import React, { useState } from "react";
import { BellIcon, BellOffIcon, ChevronDownIcon, LockIcon } from "@/components/ui/icons";
import type { DevicePushState } from "./use-device-push";

export function HomeScreenInstallSteps({
  needsIOSInstall,
  dataTestId,
}: {
  needsIOSInstall: boolean;
  dataTestId?: string;
}) {
  return (
    <ol
      data-testid={dataTestId}
      className="rounded-xl border-2 border-black bg-[#FFFDF7] px-3.5 py-2.5 text-xs font-semibold text-neutral-800 space-y-1 list-decimal list-inside"
    >
      {needsIOSInstall ? (
        <>
          <li>Tap the Share button in Safari.</li>
          <li>Scroll down and tap Add to Home Screen.</li>
          <li>Open the app from your Home Screen and turn on notifications.</li>
        </>
      ) : (
        <>
          <li>Tap the ⋮ menu in Chrome.</li>
          <li>Tap Add to Home screen.</li>
          <li>Open the app from your Home screen and turn on notifications.</li>
        </>
      )}
    </ol>
  );
}

export function DevicePushCard({ push }: { push: DevicePushState }) {
  const [showInstallGuide, setShowInstallGuide] = useState(false);

  const subtitle = push.enabled
    ? "On for this device"
    : push.otherDeviceCount > 0
      ? push.otherDeviceCount === 1
        ? "Off on this device · On for 1 other"
        : `Off on this device · On for ${push.otherDeviceCount} others`
      : "Off on this device";

  return (
    <section
      data-testid="push-alerts-control"
      data-push-enabled={push.enabled ? "true" : "false"}
      className={`rounded-2xl border-2 border-black p-4 space-y-3 transition-colors ${
        push.enabled ? "bg-[#F4FCE3]" : "bg-[#FAFAFA]"
      }`}
    >
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <span
            aria-hidden="true"
            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border-2 border-black ${
              push.enabled ? "bg-[#ccff00] text-black" : "bg-neutral-200 text-neutral-600"
            }`}
          >
            {push.enabled ? (
              <BellIcon className="h-5 w-5 stroke-[2.25]" />
            ) : (
              <BellOffIcon className="h-5 w-5 stroke-[2.25]" />
            )}
          </span>
          <div className="min-w-0">
            <h3 className="font-display text-lg font-black uppercase text-black leading-tight">
              Push Notifications
            </h3>
            <p
              className={`mt-0.5 flex items-center gap-1.5 text-xs font-bold ${
                push.enabled ? "text-[#3f6212]" : "text-neutral-600"
              }`}
            >
              <span
                aria-hidden="true"
                className={`inline-block h-2 w-2 shrink-0 rounded-full ${
                  push.enabled ? "bg-[#65a30d]" : "bg-[#E32929]"
                }`}
              />
              <span>{subtitle}</span>
            </p>
          </div>
        </div>

        <button
          type="button"
          role="switch"
          aria-checked={push.enabled}
          aria-label="Push notifications on this device"
          disabled={push.busy || (!push.enabled && push.needsIOSInstall)}
          onClick={push.handleToggle}
          data-testid={push.enabled ? "disable-court-alerts-button" : "enable-court-alerts-button"}
          className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full border-2 border-black transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
            push.enabled ? "bg-[#ccff00]" : "bg-neutral-200 hover:bg-neutral-300"
          }`}
        >
          <span
            aria-hidden="true"
            className={`inline-block h-5 w-5 rounded-full bg-black transition-transform ${
              push.enabled ? "translate-x-5" : "translate-x-0.5"
            }`}
          />
        </button>
      </div>

      {push.showHomeScreenPill && (
        <div className="space-y-2">
          <button
            type="button"
            onClick={() => setShowInstallGuide((prev) => !prev)}
            aria-expanded={showInstallGuide}
            data-testid={push.needsIOSInstall ? "ios-install-push-guide" : "platform-push-guide"}
            className="inline-flex items-center gap-2 rounded-full border-2 border-black bg-[#fef9c3] hover:bg-[#fef08a] px-3.5 py-1.5 text-xs font-black text-black transition-colors cursor-pointer"
          >
            <LockIcon className="h-3.5 w-3.5 shrink-0 stroke-[2.25]" />
            <span>Requires home screen app</span>
            <ChevronDownIcon
              className={`h-3.5 w-3.5 shrink-0 stroke-[2.5] transition-transform ${
                showInstallGuide ? "rotate-180" : ""
              }`}
            />
          </button>

          {showInstallGuide && <HomeScreenInstallSteps needsIOSInstall={push.needsIOSInstall} />}
        </div>
      )}

      {push.otherPlatformWarning && (
        <p
          data-testid="platform-push-guide"
          className="rounded-xl border-2 border-black bg-[#fef9c3] px-3 py-2 text-xs font-bold text-black"
        >
          {push.otherPlatformWarning}
        </p>
      )}

      {push.statusMessage && (
        <p role="status" className="text-xs font-bold text-[#3f6212]">
          {push.statusMessage}
        </p>
      )}
      {push.errorMessage && (
        <p role="alert" className="text-xs font-bold text-red-700">
          {push.errorMessage}
        </p>
      )}
    </section>
  );
}
