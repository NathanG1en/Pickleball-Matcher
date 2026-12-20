"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { endSessionAction } from "@/app/actions/sessions";
import { endOpenPlaySessionAction } from "@/app/actions/open-play";
import { createIdempotencyKey } from "@/lib/utils/idempotency";
import { markSessionEnded } from "@/lib/animations/session-signoff";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";

export interface EndSessionNowButtonProps {
  readonly groupId: string;
  readonly sessionId: string;
  readonly sessionType?: string | null;
  readonly sessionVersion?: number;
  /** Games in the current round that have no result yet; named in the confirmation. */
  readonly gamesInProgress?: number;
  /** Compact inline style for single-row active session card headers. */
  readonly compact?: boolean;
}

export function endSessionWarning(sessionType: string | null | undefined, gamesInProgress: number): string {
  const irreversible = "A session can't be reopened after it ends.";
  if (sessionType === "open_play") return `Players won't be able to log more games. ${irreversible}`;
  if (gamesInProgress > 0) {
    const games = gamesInProgress === 1 ? "1 game is" : `${gamesInProgress} games are`;
    return `${games} still in progress and won't be recorded. ${irreversible}`;
  }
  return irreversible;
}

export function EndSessionNowButton({
  groupId,
  sessionId,
  sessionType,
  sessionVersion = 1,
  gamesInProgress = 0,
  compact = false,
}: EndSessionNowButtonProps) {
  const [isConfirmOpen, setIsConfirmOpen] = useState(false);
  const router = useRouter();
  const [isPending, setIsPending] = useState(false);
  const [isEnded, setIsEnded] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleEndSession = async () => {
    setIsConfirmOpen(false);
    setIsPending(true);
    setError(null);
    try {
      const res =
        sessionType === "open_play"
          ? await endOpenPlaySessionAction({ groupId, sessionId })
          : await endSessionAction({
              groupId,
              sessionId,
              sessionVersion,
              idempotencyKey: createIdempotencyKey("end_now"),
            });

      if (res.ok) {
        setIsEnded(true);
        markSessionEnded(groupId, sessionId);
        router.refresh();
      } else {
        setError(res.error ?? "Failed to end session.");
      }
    } catch {
      setError("Failed to end session.");
    } finally {
      setIsPending(false);
    }
  };

  return (
    <div className={compact ? "inline-flex flex-col items-end" : "h-full flex flex-col justify-stretch"}>
      <button
        type="button"
        onClick={() => setIsConfirmOpen(true)}
        disabled={isPending || isEnded}
        data-testid="end-session-now-button"
        aria-label="End session"
        title="End session"
        className={
          compact
            ? "inline-flex items-center justify-center shrink-0 h-9 w-9 rounded-xl bg-white hover:bg-red-50 text-red-600 border-2 border-black active:translate-x-0.5 active:translate-y-0.5 transition-[transform,background-color,box-shadow,border-color,color,opacity] disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
            : "flex items-center justify-center text-center w-full h-full py-2 sm:py-3.5 px-2 sm:px-3 rounded-xl bg-danger hover:bg-danger-hover text-black border-2 border-black text-sm sm:text-sm font-bold leading-tight shadow-[2px_2px_0px_0px_#000] transition-transform active:translate-x-0.5 active:translate-y-0.5 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
        }
      >
        {compact ? (
          <svg
            viewBox="0 0 16 16"
            className="h-3.5 w-3.5 shrink-0"
            aria-hidden="true"
          >
            <rect x="2.5" y="2.5" width="11" height="11" rx="2" fill="currentColor" />
          </svg>
        ) : isPending || isEnded ? (
          "Ending..."
        ) : (
          <>
            <span className="sm:hidden">End</span>
            <span className="hidden sm:inline">End Session</span>
          </>
        )}
      </button>
      <ConfirmDialog
        isOpen={isConfirmOpen}
        onClose={() => setIsConfirmOpen(false)}
        onConfirm={handleEndSession}
        title="End this session?"
        description={endSessionWarning(sessionType, gamesInProgress)}
        confirmText="End Session"
        cancelText="Keep playing"
        confirmDataTestId="confirm-end-session-now"
      />
      {error && (
        <p role="alert" className="text-xs font-bold text-red-600 mt-1 text-center">
          {error}
        </p>
      )}
    </div>
  );
}
