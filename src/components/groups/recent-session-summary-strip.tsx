"use client";

import React, { useState } from "react";
import type { PastSessionData } from "./past-sessions-list";
import { SessionSummarySheet } from "./session-summary-sheet";
import { useHydrated } from "@/lib/utils/hydration";

export function RecentSessionSummaryStrip({
  groupId,
  session,
}: {
  groupId: string;
  session: PastSessionData;
}) {
  const isHydrated = useHydrated();
  const [isOpen, setIsOpen] = useState(false);

  const formattedDate = isHydrated
    ? new Date(session.startedAt).toLocaleDateString("en-US", { month: "short", day: "numeric" })
    : "";

  return (
    <>
      <button
        type="button"
        onClick={() => setIsOpen(true)}
        data-testid="open-recent-session-summary-button"
        className="w-full flex items-center justify-between gap-3 pt-3 border-t-2 border-black/15 text-left hover:opacity-80 transition-opacity cursor-pointer"
      >
        <span className="inline-flex items-center gap-2 text-xs sm:text-sm font-bold text-neutral-700 min-w-0">
          <span className="w-3 h-3 rounded-full border-2 border-black bg-[#ccff00] shrink-0" />
          <span className="truncate" suppressHydrationWarning>
            Last session{formattedDate ? ` · ${formattedDate}` : ""}
          </span>
        </span>
        <span className="text-xs sm:text-sm font-black text-black shrink-0 whitespace-nowrap">
          See summary →
        </span>
      </button>

      <SessionSummarySheet
        isOpen={isOpen}
        onClose={() => setIsOpen(false)}
        groupId={groupId}
        session={session}
      />
    </>
  );
}
