"use client";

import { Badge } from "@/components/ui/badge";
import { LockIcon, PencilIcon } from "@/components/ui/icons";

/** The round's title, its status, and (for an organizer) Add Game and the manual edit lock. */
export function RoundHeader({
  roundNumber,
  status,
  canManage,
  onAddGame,
  isUnlocked,
  onLock,
  onRequestUnlock,
}: {
  roundNumber: number;
  status: "proposed" | "started" | "completed";
  canManage: boolean;
  onAddGame?: () => void;
  isUnlocked: boolean;
  onLock: () => void;
  onRequestUnlock: () => void;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div className="flex items-center gap-2 min-w-0">
        <h1 className="font-display text-2xl sm:text-3xl md:text-4xl font-black uppercase tracking-tight text-black truncate">
          Round {roundNumber}
        </h1>
      </div>

      <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
        {status === "proposed" && (
          canManage ? (
            <>
              {canManage && onAddGame && (
                <button
                  type="button"
                  onClick={onAddGame}
                  className="inline-flex min-h-10 sm:min-h-11 items-center justify-center gap-1 px-3 py-2 rounded-xl bg-white border-2 border-black font-bold text-xs sm:text-sm leading-tight text-center text-black shadow-[2px_2px_0px_0px_#000] hover:bg-neutral-50 active:translate-x-0.5 active:translate-y-0.5 transition-[transform,background-color,box-shadow,border-color,color,opacity] cursor-pointer touch-manipulation select-none"
                >
                  <span>+ Add Game</span>
                </button>
              )}
              {isUnlocked ? (
                <button
                  type="button"
                  onClick={onLock}
                  className="inline-flex min-h-10 sm:min-h-11 items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-accent border-2 border-black font-bold text-xs sm:text-sm leading-tight text-center text-black shadow-[2px_2px_0px_0px_#000] hover:bg-accent-hover active:translate-x-0.5 active:translate-y-0.5 transition-[transform,background-color,box-shadow,border-color,color,opacity] cursor-pointer touch-manipulation select-none"
                >
                  <LockIcon className="h-3.5 w-3.5 shrink-0" />
                  <span>Lock</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onRequestUnlock}
                  className="inline-flex min-h-10 sm:min-h-11 items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-white border-2 border-black font-bold text-xs sm:text-sm leading-tight text-center text-black shadow-[2px_2px_0px_0px_#000] hover:bg-neutral-50 active:translate-x-0.5 active:translate-y-0.5 transition-[transform,background-color,box-shadow,border-color,color,opacity] cursor-pointer touch-manipulation select-none"
                >
                  <PencilIcon className="h-3.5 w-3.5 shrink-0" />
                  <span>Manual Edit</span>
                </button>
              )}
            </>
          ) : (
            <Badge variant="warning">Upcoming Round</Badge>
          )
        )}
        {status === "started" && <Badge variant="success">In Progress</Badge>}
        {status === "completed" && <Badge variant="default">Completed</Badge>}
      </div>
    </div>
  );
}
