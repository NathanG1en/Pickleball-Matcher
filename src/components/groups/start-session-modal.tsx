"use client";

import { useId, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { startOpenPlaySessionAction } from "@/app/actions/open-play";
import { buildSessionDateFromInput, toLocalDateInputValue } from "@/lib/utils/date";
import { PlusIcon, ZapIcon, UsersIcon } from "@/components/ui/icons";
import { BottomSheet } from "@/components/ui/bottom-sheet";
import { Toast } from "@/components/ui/toast";

const headerPlusButtonClass =
  "relative inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border-2 border-ink bg-accent hover:bg-accent-hover text-ink shadow-[var(--shadow-btn-sm)] active:translate-x-0.5 active:translate-y-0.5 active:shadow-[var(--shadow-btn-pressed)] transition-[transform,background-color,box-shadow] cursor-pointer select-none [-webkit-touch-callout:none] touch-manipulation disabled:opacity-60 disabled:cursor-not-allowed before:absolute before:-inset-1 before:content-['']";

export function StartSessionModal({
  groupId,
  variant = "full",
}: {
  groupId: string;
  variant?: "full" | "header-plus";
}) {
  const router = useRouter();
  const generatedId = useId();
  const isHeaderPlus = variant === "header-plus";
  const dateInputId = isHeaderPlus ? `${generatedId}-open-play-start-date` : "open-play-start-date";
  const [isOpen, setIsOpen] = useState(false);
  const [isStartingOpenPlay, setIsStartingOpenPlay] = useState(false);
  const [openPlayError, setOpenPlayError] = useState<string | null>(null);
  const [openPlayDate, setOpenPlayDate] = useState(() => toLocalDateInputValue());
  const todayStr = toLocalDateInputValue();

  const handleStartOpenPlay = async () => {
    setOpenPlayError(null);
    setIsStartingOpenPlay(true);
    try {
      let startedAt: string | undefined;
      if (openPlayDate && openPlayDate !== todayStr) {
        const parsed = buildSessionDateFromInput(openPlayDate);
        if (!parsed) {
          setOpenPlayError("Enter a valid session date.");
          setIsStartingOpenPlay(false);
          return;
        }
        startedAt = parsed.toISOString();
      }
      const res = await startOpenPlaySessionAction({ groupId, startedAt });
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

  const openSheet = () => {
    setOpenPlayError(null);
    setOpenPlayDate(toLocalDateInputValue());
    setIsOpen(true);
  };

  return (
    <div className={isHeaderPlus ? "inline-flex" : "w-full"}>
      {isHeaderPlus ? (
        <button
          type="button"
          onClick={openSheet}
          aria-label="Start new session"
          title="Start new session"
          data-testid="header-start-session-button"
          className={headerPlusButtonClass}
        >
          <PlusIcon className="h-4 w-4 stroke-[2.75]" />
        </button>
      ) : (
        <button
          type="button"
          onClick={openSheet}
          data-testid="start-new-session-button"
          data-tour="start-session-btn"
          className="w-full min-h-[52px] py-3.5 px-6 rounded-2xl bg-accent hover:bg-accent-hover text-black border-[3px] border-black text-base sm:text-lg font-black tracking-tight shadow-[3px_3px_0px_0px_#000] hover:shadow-[4px_4px_0px_0px_#000] active:translate-x-0.5 active:translate-y-0.5 active:shadow-[1px_1px_0px_0px_#000] transition-[transform,background-color,box-shadow,border-color,color,opacity] flex items-center justify-center gap-2.5 cursor-pointer"
        >
          <span
            aria-hidden="true"
            className="w-7 h-7 rounded-full bg-black text-accent flex items-center justify-center shrink-0"
          >
            <svg viewBox="0 0 24 24" fill="currentColor" className="w-3.5 h-3.5 ml-0.5">
              <path d="M8 5v14l11-7z" />
            </svg>
          </span>
          <span>Start New Session</span>
        </button>
      )}

      <BottomSheet
        isOpen={isOpen}
        onClose={() => {
          if (!isStartingOpenPlay) setIsOpen(false);
        }}
        ariaLabel="Start New Session"
        dataTestId="start-session-sheet"
      >
        <div className="pr-14">
          <h2
            id="start-session-title"
            className="font-display text-xl sm:text-2xl font-black uppercase text-black"
          >
            Start New Session
          </h2>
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
              <div className="w-7 h-7 rounded-lg border-2 border-black bg-accent flex items-center justify-center shrink-0">
                <ZapIcon className="w-4 h-4 text-black" />
              </div>
              <h3 className="font-display text-base sm:text-lg font-black uppercase text-black">
                Predetermined Matchmaking
              </h3>
            </div>
            <p className="text-xs font-semibold text-neutral-600 leading-relaxed">
              Auto-paired rounds with fair sit-outs.
            </p>
            <Link
              href={`/g/${groupId}/sessions/new?type=normal`}
              data-testid="select-normal-session-button"
              onClick={() => setIsOpen(false)}
              className="inline-flex w-full min-h-[44px] items-center justify-center rounded-xl bg-black hover:bg-neutral-800 text-white text-sm font-bold shadow-[2px_2px_0px_0px_rgba(0,0,0,0.3)] active:translate-x-0.5 active:translate-y-0.5 transition-[transform,background-color,box-shadow,border-color,color,opacity]"
            >
              Select Matchmaking →
            </Link>
          </div>

          {/* Option 2: Open Play */}
          <div className="rounded-2xl border-2 border-black bg-white p-4 space-y-2.5">
            <div className="flex items-center gap-2">
              <div className="w-7 h-7 rounded-lg border-2 border-black bg-sky-200 flex items-center justify-center shrink-0">
                <UsersIcon className="w-4 h-4 text-black" />
              </div>
              <h3 className="font-display text-base sm:text-lg font-black uppercase text-black">
                Open Play
              </h3>
            </div>
            <p className="text-xs font-semibold text-neutral-600 leading-relaxed">
              Pick your own teams and log games.
            </p>
            <div>
              <label
                htmlFor={dateInputId}
                className="block text-xs font-bold text-neutral-700 mb-1"
              >
                Session Date
              </label>
              <input
                id={dateInputId}
                type="date"
                max={todayStr}
                value={openPlayDate}
                onChange={(e) => setOpenPlayDate(e.target.value)}
                disabled={isStartingOpenPlay}
                data-testid="open-play-date-input"
                className="w-full h-11 px-3 text-base sm:text-sm font-bold rounded-xl border-2 border-black/20 focus:border-black focus:outline-none bg-white"
              />
            </div>
            <button
              type="button"
              disabled={isStartingOpenPlay}
              data-testid="select-open-play-button"
              onClick={handleStartOpenPlay}
              className="inline-flex w-full min-h-[44px] items-center justify-center rounded-xl bg-black hover:bg-neutral-800 text-white text-sm font-bold shadow-[2px_2px_0px_0px_rgba(0,0,0,0.3)] active:translate-x-0.5 active:translate-y-0.5 transition-[transform,background-color,box-shadow,border-color,color,opacity] cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
            >
              {isStartingOpenPlay ? "Starting Open Play..." : "Start Open Play →"}
            </button>
          </div>
        </div>
      </BottomSheet>
    </div>
  );
}

export function StartOpenPlayButton({
  groupId,
  variant = "full",
}: {
  groupId: string;
  variant?: "full" | "header-plus";
}) {
  const router = useRouter();
  const isHeaderPlus = variant === "header-plus";
  const [isStarting, setIsStarting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleStart = async () => {
    setError(null);
    setIsStarting(true);
    try {
      const res = await startOpenPlaySessionAction({ groupId });
      if (!res.ok) {
        setError(res.error);
        setIsStarting(false);
        return;
      }
      router.push(`/g/${groupId}/sessions/${res.data.id}`);
    } catch {
      setError("Failed to start open play session.");
      setIsStarting(false);
    }
  };

  if (isHeaderPlus) {
    return (
      <>
        <button
          type="button"
          onClick={handleStart}
          disabled={isStarting}
          aria-label={isStarting ? "Starting open play" : "Start open play"}
          title="Start open play"
          data-testid="header-start-open-play-button"
          className={headerPlusButtonClass}
        >
          <PlusIcon className="h-4 w-4 stroke-[2.75]" />
        </button>
        {error && (
          <Toast role="alert" onDismiss={() => setError(null)}>
            <span>{error}</span>
          </Toast>
        )}
      </>
    );
  }

  return (
    <div className="w-full space-y-2">
      <button
        type="button"
        onClick={handleStart}
        disabled={isStarting}
        data-testid="start-open-play-member-button"
        className="w-full min-h-[52px] py-3.5 px-6 rounded-2xl bg-accent hover:bg-accent-hover text-black border-[3px] border-black text-base sm:text-lg font-black tracking-tight shadow-[3px_3px_0px_0px_#000] hover:shadow-[4px_4px_0px_0px_#000] active:translate-x-0.5 active:translate-y-0.5 active:shadow-[1px_1px_0px_0px_#000] transition-[transform,background-color,box-shadow,border-color,color,opacity] flex items-center justify-center gap-2.5 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
      >
        <span
          aria-hidden="true"
          className="w-7 h-7 rounded-full bg-black text-accent flex items-center justify-center shrink-0"
        >
          <svg viewBox="0 0 24 24" fill="currentColor" className="w-3.5 h-3.5 ml-0.5">
            <path d="M8 5v14l11-7z" />
          </svg>
        </span>
        <span>{isStarting ? "Starting Open Play..." : "Start Open Play"}</span>
      </button>
      {error && (
        <div role="alert" className="p-3 rounded-xl bg-rose-50 border-2 border-rose-300 text-rose-900 font-bold text-xs">
          {error}
        </div>
      )}
    </div>
  );
}
