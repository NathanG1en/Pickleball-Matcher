"use client";

import React, { useState } from "react";
import Link from "next/link";
import { BottomSheet } from "@/components/ui/bottom-sheet";
import { CheckIcon, UsersIcon } from "@/components/ui/icons";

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
        ariaLabel="New Poll"
        dataTestId="new-poll-type-sheet"
      >
        <div className="space-y-4">
          <h2 className="font-display text-xl sm:text-2xl font-black uppercase text-black">
            New Poll
          </h2>

          <div className="space-y-3">
            <div className="rounded-2xl border-2 border-black bg-white p-4 space-y-2.5">
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-lg border-2 border-black bg-[#ccff00] flex items-center justify-center shrink-0">
                  <CheckIcon className="w-4 h-4 text-black" />
                </div>
                <h3 className="font-display text-base sm:text-lg font-black uppercase text-black">
                  Court Vote
                </h3>
              </div>
              <p className="text-xs font-semibold text-neutral-600 leading-relaxed">
                Vote on a court for one play time.
              </p>
              <Link
                href={`/g/${groupId}/polls/new?type=vote`}
                data-testid="select-vote-poll-button"
                onClick={() => setIsOpen(false)}
                className="inline-flex w-full min-h-[44px] items-center justify-center rounded-xl bg-black hover:bg-neutral-800 text-white text-sm font-bold shadow-[2px_2px_0px_0px_rgba(0,0,0,0.3)] active:translate-x-0.5 active:translate-y-0.5 transition-all"
              >
                Court Vote →
              </Link>
            </div>

            <div className="rounded-2xl border-2 border-black bg-white p-4 space-y-2.5">
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-lg border-2 border-black bg-[#bae6fd] flex items-center justify-center shrink-0">
                  <UsersIcon className="w-4 h-4 text-black" />
                </div>
                <h3 className="font-display text-base sm:text-lg font-black uppercase text-black">
                  Open Signup
                </h3>
              </div>
              <p className="text-xs font-semibold text-neutral-600 leading-relaxed">
                Post court &amp; time slots anyone can join.
              </p>
              <Link
                href={`/g/${groupId}/polls/new?type=open_signup`}
                data-testid="select-open-signup-poll-button"
                onClick={() => setIsOpen(false)}
                className="inline-flex w-full min-h-[44px] items-center justify-center rounded-xl bg-black hover:bg-neutral-800 text-white text-sm font-bold shadow-[2px_2px_0px_0px_rgba(0,0,0,0.3)] active:translate-x-0.5 active:translate-y-0.5 transition-all"
              >
                Open Signup →
              </Link>
            </div>
          </div>
        </div>
      </BottomSheet>
    </>
  );
}
