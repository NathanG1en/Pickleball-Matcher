"use client";

import React, { useState } from "react";
import { BellIcon } from "@/components/ui/icons";
import { BottomSheet } from "@/components/ui/bottom-sheet";
import { PushAlertsControl } from "./push-alerts-control";

export function GroupNotificationsTrigger({
  groupId,
  groupName,
}: {
  groupId: string;
  groupName?: string;
}) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Group notification settings"
        title="Group notification settings"
        data-testid="group-manage-notifications-button"
        className="inline-flex h-9 w-9 items-center justify-center rounded-xl border-2 border-black bg-white hover:bg-[#ccff00] text-black shadow-[2px_2px_0px_0px_#000] active:translate-x-0.5 active:translate-y-0.5 transition-[transform,background-color,box-shadow,border-color,color,opacity] cursor-pointer"
      >
        <BellIcon className="h-4 w-4 stroke-[2.25]" />
      </button>

      <BottomSheet
        isOpen={open}
        onClose={() => setOpen(false)}
        ariaLabel={groupName ? `${groupName} notifications` : "Group notifications"}
        dataTestId="group-manage-notifications-sheet"
      >
        <div className="space-y-3">
          <PushAlertsControl variant="settings" groupId={groupId} scopeLabel={groupName} />
        </div>
      </BottomSheet>
    </>
  );
}
