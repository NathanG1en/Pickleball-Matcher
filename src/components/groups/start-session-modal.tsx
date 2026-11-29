"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { XIcon, ZapIcon, UsersIcon } from "@/components/ui/icons";

export function StartSessionModal({ groupId }: { groupId: string }) {
  const [isOpen, setIsOpen] = useState(false);
  const modalRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setIsOpen(false);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen]);

  return (
    <div className="w-full">
      <button
        type="button"
        onClick={() => setIsOpen(true)}
        data-testid="start-new-session-button"
        className="w-full min-h-[48px] sm:min-h-[52px] py-3 px-6 rounded-xl bg-[#ccff00] hover:bg-[#b8eb00] text-black border-2 border-black text-base sm:text-lg font-black uppercase tracking-wide shadow-[3px_3px_0px_0px_#000] hover:shadow-[4px_4px_0px_0px_#000] active:translate-x-0.5 active:translate-y-0.5 active:shadow-[1px_1px_0px_0px_#000] transition-all flex items-center justify-center cursor-pointer"
      >
        Start New Session
      </button>

      {isOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="start-session-title"
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/60 backdrop-blur-xs"
          onClick={(e) => {
            if (e.target === e.currentTarget) setIsOpen(false);
          }}
        >
          <div
            ref={modalRef}
            className="w-full sm:max-w-lg bg-[#FFFDF7] border-t-2 sm:border-2 border-black rounded-t-2xl sm:rounded-2xl p-5 sm:p-6 shadow-[6px_6px_0px_0px_rgba(0,0,0,0.4)] space-y-4 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between gap-3">
              <h2
                id="start-session-title"
                className="font-display text-xl sm:text-2xl font-black uppercase text-black"
              >
                Start New Session
              </h2>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                aria-label="Close"
                className="p-1 rounded-lg text-neutral-600 hover:text-black hover:bg-neutral-100 transition-colors cursor-pointer"
              >
                <XIcon className="w-5 h-5" />
              </button>
            </div>

            <p className="text-sm font-bold text-neutral-700 leading-snug">
              Start a session with predetermined matchmaking or open play.
            </p>

            <div className="space-y-3 pt-1">
              {/* Option 1: Predetermined Matchmaking */}
              <div className="rounded-xl border-2 border-black bg-white p-4 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <div className="w-7 h-7 rounded-lg border-2 border-black bg-[#ccff00] flex items-center justify-center shrink-0">
                      <ZapIcon className="w-4 h-4 text-black" />
                    </div>
                    <h3 className="font-display text-base sm:text-lg font-black uppercase text-black">
                      Predetermined Matchmaking
                    </h3>
                  </div>
                </div>
                <p className="text-xs font-semibold text-neutral-600 leading-relaxed">
                  Algorithmic pairings balanced by skill rating, fair sit-outs, and official round progression.
                </p>
                <Link
                  href={`/g/${groupId}/sessions/new?type=normal`}
                  data-testid="select-normal-session-button"
                  onClick={() => setIsOpen(false)}
                  className="inline-flex w-full min-h-[44px] items-center justify-center rounded-xl bg-black hover:bg-neutral-800 text-white text-sm font-bold shadow-[2px_2px_0px_0px_rgba(0,0,0,0.3)] active:translate-x-0.5 active:translate-y-0.5 transition-all"
                >
                  Select Matchmaking →
                </Link>
              </div>

              {/* Option 2: Open Play */}
              <div className="rounded-xl border-2 border-black bg-white p-4 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <div className="w-7 h-7 rounded-lg border-2 border-black bg-[#bae6fd] flex items-center justify-center shrink-0">
                      <UsersIcon className="w-4 h-4 text-black" />
                    </div>
                    <h3 className="font-display text-base sm:text-lg font-black uppercase text-black">
                      Open Play
                    </h3>
                  </div>
                </div>
                <p className="text-xs font-semibold text-neutral-600 leading-relaxed">
                  Drop-in play where players self-organize courts and record pickup games at their own pace.
                </p>
                <Link
                  href={`/g/${groupId}/sessions/new?type=open_play`}
                  data-testid="select-open-play-button"
                  onClick={() => setIsOpen(false)}
                  className="inline-flex w-full min-h-[44px] items-center justify-center rounded-xl bg-black hover:bg-neutral-800 text-white text-sm font-bold shadow-[2px_2px_0px_0px_rgba(0,0,0,0.3)] active:translate-x-0.5 active:translate-y-0.5 transition-all"
                >
                  Select Open Play →
                </Link>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

