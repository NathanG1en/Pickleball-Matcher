"use client";

import { useState, type Dispatch } from "react";
import { setMyAttendanceAction } from "@/app/actions/sessions";
import type { LiveSessionEvent } from "@/lib/rounds/live-session-reducer";
import type { AttendanceRecord } from "@/lib/domain/types";

/** A player saying they're leaving after this round, or staying after all. */
export function useMyAttendance({
  groupId,
  sessionId,
  viewerPlayerId,
  dispatch,
}: {
  groupId: string;
  sessionId: string;
  viewerPlayerId: string | null;
  dispatch: Dispatch<LiveSessionEvent>;
}) {
  const [isPending, setIsPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const setPresent = async (present: boolean) => {
    if (!viewerPlayerId || isPending) return;
    setIsPending(true);
    setError(null);
    try {
      const res = await setMyAttendanceAction({ groupId, sessionId, present });
      if (!res.ok) {
        setError(res.error);
        return;
      }
      dispatch({ type: "ownAttendanceChanged", playerId: viewerPlayerId, leftRound: res.data.leftRound });
    } catch {
      setError("Couldn't update your attendance. Please try again.");
    } finally {
      setIsPending(false);
    }
  };
  return { isPending, error, setPresent };
}

/** A player's own way to head home early without leaving the group. */
export function MyAttendanceSection({
  viewerAttendance,
  isPending,
  error,
  onSetPresent,
}: {
  viewerAttendance: AttendanceRecord;
  isPending: boolean;
  error: string | null;
  onSetPresent: (present: boolean) => void;
}) {
  const isStaying = viewerAttendance.leftRound === null;
  return (
    <section data-testid="my-attendance" className="space-y-3 rounded-2xl border-2 border-black bg-white p-4">
      <p className="text-sm font-bold text-black">
        {isStaying
          ? "Heading home early? Let the organizer know and you won't be put in another round."
          : `You're out from Round ${viewerAttendance.leftRound}. You won't be put in another round.`}
      </p>
      <button
        type="button"
        onClick={() => onSetPresent(!isStaying)}
        disabled={isPending}
        data-testid={isStaying ? "leave-after-game-button" : "stay-in-session-button"}
        className="inline-flex min-h-11 shrink-0 items-center rounded-xl border-2 border-black bg-surface px-3 text-sm font-bold text-black shadow-[2px_2px_0px_0px_#000] hover:bg-accent active:translate-x-0.5 active:translate-y-0.5 disabled:cursor-not-allowed disabled:shadow-none disabled:bg-neutral-200 disabled:text-neutral-600 disabled:border-neutral-400 disabled:hover:bg-neutral-200 cursor-pointer"
      >
        {isPending ? "Saving…" : isStaying ? "I'm leaving after this round" : "I'm staying"}
      </button>
      {error && <p role="alert" className="w-full text-xs font-black text-black">{error}</p>}
    </section>
  );
}
