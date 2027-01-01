"use client";

import Link from "next/link";
import { UsersIcon, ZapIcon } from "@/components/ui/icons";

type MatchmakingAction =
  | {
      readonly type: "link";
      readonly href: string;
      readonly onClick?: () => void;
    }
  | {
      readonly type: "button";
      readonly onClick: () => void;
    };

export interface SessionFormatOptionsProps {
  readonly matchmakingAction: MatchmakingAction;
  readonly openPlayDate: string;
  readonly maxDate: string;
  readonly dateInputId: string;
  readonly onOpenPlayDateChange: (value: string) => void;
  readonly onStartOpenPlay: () => void;
  readonly isStartingOpenPlay: boolean;
  readonly headingLevel?: "h2" | "h3";
  readonly layout?: "stack" | "grid";
}

const actionButtonClass =
  "inline-flex w-full min-h-[44px] items-center justify-center rounded-xl bg-black hover:bg-neutral-800 text-white text-sm font-bold shadow-[2px_2px_0px_0px_rgba(0,0,0,0.3)] active:translate-x-0.5 active:translate-y-0.5 transition-[transform,background-color,box-shadow,border-color,color,opacity]";

export function SessionFormatOptions({
  matchmakingAction,
  openPlayDate,
  maxDate,
  dateInputId,
  onOpenPlayDateChange,
  onStartOpenPlay,
  isStartingOpenPlay,
  headingLevel = "h3",
  layout = "stack",
}: SessionFormatOptionsProps) {
  const Heading = headingLevel;
  const containerClass =
    layout === "grid" ? "grid grid-cols-1 md:grid-cols-2 gap-4" : "space-y-3 pt-1";

  return (
    <div className={containerClass}>
      {/* Option 1: Predetermined Matchmaking */}
      <div className="rounded-2xl border-2 border-ink bg-white p-4 flex flex-col justify-between gap-2.5">
        <div className="space-y-2.5">
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-lg border-2 border-ink bg-accent flex items-center justify-center shrink-0">
              <ZapIcon className="w-4 h-4 text-ink" />
            </div>
            <Heading className="font-display text-base sm:text-lg font-black uppercase text-ink">
              Predetermined Matchmaking
            </Heading>
          </div>
          <p className="text-xs font-semibold text-neutral-600 leading-relaxed">
            Auto-paired rounds with fair sit-outs.
          </p>
        </div>

        {matchmakingAction.type === "link" ? (
          <Link
            href={matchmakingAction.href}
            data-testid="select-normal-session-button"
            onClick={matchmakingAction.onClick}
            className={actionButtonClass}
          >
            Start Matchmaking →
          </Link>
        ) : (
          <button
            type="button"
            data-testid="select-normal-session-button"
            onClick={matchmakingAction.onClick}
            className={`${actionButtonClass} cursor-pointer`}
          >
            Start Matchmaking →
          </button>
        )}
      </div>

      {/* Option 2: Open Play */}
      <div className="rounded-2xl border-2 border-ink bg-white p-4 flex flex-col justify-between gap-2.5">
        <div className="space-y-2.5">
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-lg border-2 border-ink bg-sky-200 flex items-center justify-center shrink-0">
              <UsersIcon className="w-4 h-4 text-ink" />
            </div>
            <Heading className="font-display text-base sm:text-lg font-black uppercase text-ink">
              Open Play
            </Heading>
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
              max={maxDate}
              value={openPlayDate}
              onChange={(e) => onOpenPlayDateChange(e.target.value)}
              disabled={isStartingOpenPlay}
              data-testid="open-play-date-input"
              className="w-full h-11 px-3 text-base sm:text-sm font-bold rounded-xl border-2 border-ink/20 focus:border-ink focus:outline-none bg-white"
            />
          </div>
        </div>

        <button
          type="button"
          disabled={isStartingOpenPlay}
          data-testid="select-open-play-button"
          onClick={onStartOpenPlay}
          className={`${actionButtonClass} cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed`}
        >
          {isStartingOpenPlay ? "Starting Open Play..." : "Start Open Play →"}
        </button>
      </div>
    </div>
  );
}
