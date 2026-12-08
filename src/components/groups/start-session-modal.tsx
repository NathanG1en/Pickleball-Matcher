"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { startOpenPlaySessionAction } from "@/app/actions/open-play";
import { ZapIcon, UsersIcon } from "@/components/ui/icons";
import { BottomSheet } from "@/components/ui/bottom-sheet";

export function StartSessionModal({ groupId }: { groupId: string }) {
  const router = useRouter();
  const [isOpen, setIsOpen] = useState(false);
  const [isStartingOpenPlay, setIsStartingOpenPlay] = useState(false);
  const [openPlayError, setOpenPlayError] = useState<string | null>(null);

  const handleStartOpenPlay = async () => {
    setOpenPlayError(null);
    setIsStartingOpenPlay(true);
    try {
      const res = await startOpenPlaySessionAction({ groupId });
      if (!res.ok) {
        setOpenPlayError(res.error);
        setIsStartingOpenPlay(false);
        return;
      }
      setIsOpen(false);
      router.push(`/g/${groupId}/sessions/${res.data.id}`);
    } catch {
      setOpenPlayError("Failed to start open play session.");
      setIsStartingOpenPlay(false);
    }
  };

  return (
    <div className="w-full">
      <button
        type="button"
        onClick={() => {
          setOpenPlayError(null);
          setIsOpen(true);
        }}
        data-testid="start-new-session-button"
        className="w-full min-h-[52px] py-3.5 px-6 rounded-2xl bg-[#ccff00] hover:bg-[#b8eb00] text-black border-[3px] border-black text-base sm:text-lg font-black tracking-tight shadow-[3px_3px_0px_0px_#000] hover:shadow-[4px_4px_0px_0px_#000] active:translate-x-0.5 active:translate-y-0.5 active:shadow-[1px_1px_0px_0px_#000] transition-all flex items-center justify-center gap-2.5 cursor-pointer"
      >
        <span
          aria-hidden="true"
          className="w-7 h-7 rounded-full bg-black text-[#ccff00] flex items-center justify-center shrink-0"
        >
          <svg viewBox="0 0 24 24" fill="currentColor" className="w-3.5 h-3.5 ml-0.5">
            <path d="M8 5v14l11-7z" />
          </svg>
        </span>
        <span>Start New Session</span>
      </button>

      <BottomSheet
        isOpen={isOpen}
        onClose={() => {
          if (!isStartingOpenPlay) setIsOpen(false);
        }}
        ariaLabel="Start New Session"
        dataTestId="start-session-sheet"
      >
        <div>
          <h2
            id="start-session-title"
            className="font-display text-xl sm:text-2xl font-black uppercase text-black"
          >
            Start New Session
          </h2>
          <p className="text-sm font-bold text-neutral-700 leading-snug mt-1">
            Start a session with predetermined matchmaking or open play.
          </p>
        </div>

        {openPlayError && (
          <div role="alert" className="p-3 rounded-xl bg-rose-50 border-2 border-rose-300 text-rose-900 font-bold text-xs">
            {openPlayError}
          </div>
        )}

        <div className="space-y-3 pt-1">
          {/* Option 1: Predetermined Matchmaking */}
          <div className="rounded-2xl border-2 border-black bg-white p-4 space-y-2.5">
            <div className="flex items-center gap-2">
              <div className="w-7 h-7 rounded-lg border-2 border-black bg-[#ccff00] flex items-center justify-center shrink-0">
                <ZapIcon className="w-4 h-4 text-black" />
              </div>
              <h3 className="font-display text-base sm:text-lg font-black uppercase text-black">
                Predetermined Matchmaking
              </h3>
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
          <div className="rounded-2xl border-2 border-black bg-white p-4 space-y-2.5">
            <div className="flex items-center gap-2">
              <div className="w-7 h-7 rounded-lg border-2 border-black bg-[#bae6fd] flex items-center justify-center shrink-0">
                <UsersIcon className="w-4 h-4 text-black" />
              </div>
              <h3 className="font-display text-base sm:text-lg font-black uppercase text-black">
                Open Play
              </h3>
            </div>
            <p className="text-xs font-semibold text-neutral-600 leading-relaxed">
              Drop-in play where players self-organize courts and record pickup games at their own pace.
            </p>
            <button
              type="button"
              disabled={isStartingOpenPlay}
              data-testid="select-open-play-button"
              onClick={handleStartOpenPlay}
              className="inline-flex w-full min-h-[44px] items-center justify-center rounded-xl bg-black hover:bg-neutral-800 text-white text-sm font-bold shadow-[2px_2px_0px_0px_rgba(0,0,0,0.3)] active:translate-x-0.5 active:translate-y-0.5 transition-all cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
            >
              {isStartingOpenPlay ? "Starting Open Play..." : "Start Open Play →"}
            </button>
          </div>
        </div>
      </BottomSheet>
    </div>
  );
}
