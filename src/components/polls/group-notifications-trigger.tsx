"use client";

import React, { useState } from "react";
import { BellIcon, BellOffIcon } from "@/components/ui/icons";
import { BottomSheet } from "@/components/ui/bottom-sheet";
import { useDevicePush } from "@/components/notifications/use-device-push";
import { PollNotificationPreferencesCard } from "./poll-notification-preferences-card";

export function GroupNotificationsTrigger({
  groupId,
  groupName,
}: {
  groupId: string;
  groupName?: string;
}) {
  const [open, setOpen] = useState(false);
  const push = useDevicePush(false);
  const showOffState = push.synced && !push.enabled;
  const statusLabel = push.synced
    ? push.enabled
      ? "Notifications on for this device"
      : "Notifications off on this device"
    : "Group notification settings";

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={statusLabel}
        title={statusLabel}
        data-testid="group-manage-notifications-button"
        data-push-enabled={push.enabled ? "true" : "false"}
        className={`relative inline-flex h-9 w-9 items-center justify-center rounded-xl border-2 border-black shadow-[2px_2px_0px_0px_#000] active:translate-x-0.5 active:translate-y-0.5 transition-[transform,background-color,box-shadow,border-color,color,opacity] cursor-pointer ${
          push.enabled
            ? "bg-accent hover:bg-accent-hover text-black"
            : "bg-white hover:bg-neutral-100 text-neutral-500"
        }`}
      >
        {showOffState ? (
          <BellOffIcon className="h-4 w-4 stroke-[2.25]" />
        ) : (
          <BellIcon className="h-4 w-4 stroke-[2.25]" />
        )}
      </button>

      <BottomSheet
        isOpen={open}
        onClose={() => setOpen(false)}
        ariaLabel={groupName ? `${groupName} notifications` : "Group notifications"}
        dataTestId="group-manage-notifications-sheet"
      >
        <div className="space-y-3">
          <PollNotificationPreferencesCard
            push={push}
            groupId={groupId}
            scopeLabel={groupName}
          />
        </div>
      </BottomSheet>
    </>
  );
}
