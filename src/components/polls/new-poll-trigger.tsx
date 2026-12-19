"use client";

import React, { useState } from "react";
import Link from "next/link";
import { BottomSheet } from "@/components/ui/bottom-sheet";

export function NewPollTrigger({
  groupId,
  isOrganizer,
}: {
  groupId: string;
  isOrganizer: boolean;
}) {
  const [isOpen, setIsOpen] = useState(false);

  if (!isOrganizer) {
    return (
      <Link
        href={`/g/${groupId}/polls/new?type=open_signup`}
        data-testid="create-court-poll-link"
        className="px-3 py-1.5 rounded-xl bg-[#ccff00] hover:bg-[#b8eb00] text-black border-2 border-black text-sm font-bold shadow-[2px_2px_0px_0px_#000] active:translate-x-0.5 active:translate-y-0.5 transition-all"
      >
        + New Poll
      </Link>
    );
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setIsOpen(true)}
        data-testid="create-court-poll-link"
        className="px-3 py-1.5 rounded-xl bg-[#ccff00] hover:bg-[#b8eb00] text-black border-2 border-black text-sm font-bold shadow-[2px_2px_0px_0px_#000] active:translate-x-0.5 active:translate-y-0.5 transition-all cursor-pointer"
      >
        + New Poll
      </button>

      <BottomSheet
        isOpen={isOpen}
        onClose={() => setIsOpen(false)}
        ariaLabel="Create a poll"
        dataTestId="new-poll-type-sheet"
      >
        <div className="space-y-4">
          <div>
            <h2 className="font-display text-xl sm:text-2xl font-black uppercase text-black">
              New Poll
            </h2>
            <p className="text-sm font-bold text-neutral-700 leading-snug mt-1">
              Choose how your group will coordinate courts.
            </p>
          </div>

          <div className="space-y-3">
            <div className="rounded-2xl border-2 border-black bg-[#FEF9C3] p-4 space-y-2.5">
              <h3 className="font-display text-base sm:text-lg font-black uppercase text-black">
                Vote on a Court
              </h3>
              <p className="text-xs font-semibold text-neutral-700 leading-relaxed">
                Propose one play time with 2+ courts. Players vote before a deadline and you confirm the winning venue.
              </p>
              <Link
                href={`/g/${groupId}/polls/new?type=vote`}
                data-testid="select-vote-poll-button"
                onClick={() => setIsOpen(false)}
                className="inline-flex w-full min-h-[44px] items-center justify-center rounded-xl bg-black hover:bg-neutral-800 text-[#ccff00] text-sm font-bold shadow-[2px_2px_0px_0px_rgba(0,0,0,0.3)] active:translate-x-0.5 active:translate-y-0.5 transition-all"
              >
                Create Court Vote →
              </Link>
            </div>

            <div className="rounded-2xl border-2 border-black bg-[#E0F2FE] p-4 space-y-2.5">
              <h3 className="font-display text-base sm:text-lg font-black uppercase text-black">
                Open Signup
              </h3>
              <p className="text-xs font-semibold text-neutral-700 leading-relaxed">
                Post one or more court &amp; time slots. Anyone in the group can join multiple slots or add their own.
              </p>
              <Link
                href={`/g/${groupId}/polls/new?type=open_signup`}
                data-testid="select-open-signup-poll-button"
                onClick={() => setIsOpen(false)}
                className="inline-flex w-full min-h-[44px] items-center justify-center rounded-xl bg-white hover:bg-neutral-100 text-black border-2 border-black text-sm font-bold shadow-[2px_2px_0px_0px_#000] active:translate-x-0.5 active:translate-y-0.5 transition-all"
              >
                Create Open Signup →
              </Link>
            </div>
          </div>
        </div>
      </BottomSheet>
    </>
  );
}
