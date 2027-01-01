"use client";

import { useId, useState } from "react";
import { useRouter } from "next/navigation";
import { startOpenPlaySessionAction } from "@/app/actions/open-play";
import { buildSessionDateFromInput, toLocalDateInputValue } from "@/lib/utils/date";
import { PlusIcon } from "@/components/ui/icons";
import { BottomSheet } from "@/components/ui/bottom-sheet";
import { MOBILE_SCROLL_ACCENT_ICON_BUTTON_CLASS } from "@/components/ui/mobile-scroll-header";
import { Toast } from "@/components/ui/toast";
import { SessionFormatOptions } from "@/components/groups/session-format-options";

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
          className={MOBILE_SCROLL_ACCENT_ICON_BUTTON_CLASS}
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

        <SessionFormatOptions
          matchmakingAction={{
            type: "link",
            href: `/g/${groupId}/sessions/new?type=normal`,
            onClick: () => setIsOpen(false),
          }}
          openPlayDate={openPlayDate}
          maxDate={todayStr}
          dateInputId={dateInputId}
          onOpenPlayDateChange={setOpenPlayDate}
          onStartOpenPlay={handleStartOpenPlay}
          isStartingOpenPlay={isStartingOpenPlay}
          headingLevel="h3"
          layout="stack"
        />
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
          className={MOBILE_SCROLL_ACCENT_ICON_BUTTON_CLASS}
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
