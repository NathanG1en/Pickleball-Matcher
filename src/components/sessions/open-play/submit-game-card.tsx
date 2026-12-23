import React from "react";

import { FilterablePlayerSelect, type FilterablePlayerOption } from "@/components/groups/filterable-player-select";
import { PickleCelebration } from "@/components/results/pickle-celebration";
import { SegmentedTabs } from "@/components/ui/segmented-tabs";
import { CrownIcon, RotateCwIcon } from "@/components/ui/icons";

export type OpenPlayMatchType = "doubles" | "singles" | "2v1";
export type GameSlot = "t1p1" | "t1p2" | "t2p1" | "t2p2";

export interface SubmitGameCardProps {
  readonly isSessionActive: boolean;
  readonly isMember: boolean;
  readonly isViewerCheckedIn: boolean;
  readonly isJoining: boolean;
  readonly selectablePlayerCount: number;
  readonly matchType: OpenPlayMatchType;
  readonly canRotate: boolean;
  readonly t1p1: string;
  readonly t1p2: string;
  readonly t2p1: string;
  readonly t2p2: string;
  readonly hasT1P2: boolean;
  readonly hasT2P2: boolean;
  readonly t1Score: string;
  readonly t2Score: string;
  readonly isT1Winner: boolean;
  readonly isT2Winner: boolean;
  readonly isSubmittingGame: boolean;
  /** The game just recorded with a pickle score (11–0), to celebrate. */
  readonly celebratePickleId: string | null;
  readonly getSlotOptions: (slot: GameSlot) => readonly FilterablePlayerOption[];
  readonly onChangeMatchType: (matchType: OpenPlayMatchType) => void;
  readonly onClearSlots: () => void;
  readonly onRotatePartners: () => void;
  readonly onJoin: () => void;
  readonly onSubmit: (e: React.FormEvent) => void;
  readonly onSelectWinner: (team: 1 | 2) => void;
  readonly onSelectPlayer: (slot: GameSlot, playerId: string) => void;
  readonly onT1ScoreChange: (value: string) => void;
  readonly onT2ScoreChange: (value: string) => void;
}

/** Record a game: format tabs, both sides' players and scores, and the submit button. */
export function SubmitGameCard({
  isSessionActive,
  isMember,
  isViewerCheckedIn,
  isJoining,
  selectablePlayerCount,
  matchType,
  canRotate,
  t1p1,
  t1p2,
  t2p1,
  t2p2,
  hasT1P2,
  hasT2P2,
  t1Score,
  t2Score,
  isT1Winner,
  isT2Winner,
  isSubmittingGame,
  celebratePickleId,
  getSlotOptions,
  onChangeMatchType,
  onClearSlots,
  onRotatePartners,
  onJoin,
  onSubmit,
  onSelectWinner,
  onSelectPlayer,
  onT1ScoreChange,
  onT2ScoreChange,
}: SubmitGameCardProps) {
  return (
        <section
          className={
            isSessionActive
              ? "bg-surface border-2 border-black rounded-2xl p-4 sm:p-5 space-y-3"
              : "space-y-3"
          }
          data-testid="submit-game-card"
        >
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-display text-xl sm:text-2xl font-black uppercase text-black">
          {isSessionActive ? "Submit Game" : "Add Game"}
        </h2>

        {isViewerCheckedIn &&
          selectablePlayerCount >= (matchType === "doubles" ? 4 : matchType === "2v1" ? 3 : 2) && (
            <button
              type="button"
              onClick={onClearSlots}
              data-testid="clear-slots-button"
              title="Clear all player selections and scores"
              className="text-xs sm:text-sm font-bold text-neutral-600 hover:text-black underline underline-offset-4 cursor-pointer transition-colors whitespace-nowrap"
            >
              Clear
            </button>
          )}
      </div>

      {/* Format Tabs + Rotate Row */}
      {isViewerCheckedIn && (
        <div className="flex items-center gap-2">
          <SegmentedTabs
            ariaLabel="Match format"
            size="sm"
            className="flex-1"
            value={matchType}
            onChange={onChangeMatchType}
            items={[
              { value: "doubles", label: "2v2" },
              { value: "singles", label: "1v1" },
              { value: "2v1", label: "2v1" },
            ]}
          />

          {matchType === "doubles" &&
            selectablePlayerCount >= 4 && (
              <button
                type="button"
                onClick={onRotatePartners}
                disabled={!canRotate}
                data-testid="rotate-partners-button"
                title="Split and switch partners between the 4 players"
                className="inline-flex items-center justify-center gap-1.5 self-stretch px-3 sm:px-3.5 rounded-2xl border-2 border-black bg-white hover:bg-neutral-100 text-black text-xs sm:text-sm font-bold disabled:border-neutral-300 disabled:bg-neutral-50 disabled:text-neutral-600 disabled:hover:bg-neutral-50 disabled:cursor-not-allowed cursor-pointer transition-colors whitespace-nowrap shrink-0"
              >
                <RotateCwIcon className="h-3.5 w-3.5 shrink-0" />
                <span>Rotate</span>
              </button>
            )}
        </div>
      )}

      {!isViewerCheckedIn ? (
        <div className="py-2 text-center space-y-3">
          <p className="text-xs sm:text-sm font-bold text-neutral-700">
            You must be checked in to this session to record games.
          </p>
          {isSessionActive && isMember && (
            <button
              type="button"
              onClick={onJoin}
              disabled={isJoining}
              data-testid="join-open-play-submit-button"
              className="py-2.5 px-5 rounded-xl bg-accent hover:bg-accent-hover text-black text-sm font-bold border-2 border-black shadow-[2px_2px_0px_0px_#000] active:translate-x-0.5 active:translate-y-0.5 disabled:cursor-not-allowed disabled:shadow-none disabled:bg-neutral-200 disabled:text-neutral-600 disabled:border-neutral-400 disabled:hover:bg-neutral-200 cursor-pointer"
            >
              {isJoining ? "Joining..." : "Join Open Play to Record Games"}
            </button>
          )}
        </div>
      ) : selectablePlayerCount < (matchType === "doubles" ? 4 : matchType === "2v1" ? 3 : 2) ? (
        <p className="text-xs font-bold text-neutral-600 bg-neutral-100 p-3 rounded-xl border border-neutral-300">
          Need at least {matchType === "doubles" ? "4 players" : matchType === "2v1" ? "3 players" : "2 players"} to record a {matchType} game. Add or join players above!
        </p>
      ) : (
        <form onSubmit={onSubmit} className="space-y-3">
          <div className="space-y-2.5">
            {/* Team 1 / Player 1 Block */}
            <div className="p-3 sm:p-3.5 bg-accent/15 border-2 border-black rounded-2xl space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-display text-lg sm:text-xl font-black uppercase tracking-wide text-black">
                  {matchType === "singles" ? "Player 1" : "Team 1"}
                </h3>
                <button
                  type="button"
                  onClick={() => onSelectWinner(1)}
                  aria-pressed={isT1Winner}
                  data-testid="team-1-winner-button"
                  aria-label={matchType === "singles" ? "Select Player 1 as Winner" : "Select Team 1 as Winner"}
                  className={`relative inline-flex min-h-8 py-1 items-center justify-center gap-1 px-2.5 rounded-lg border-[1.5px] border-black text-xs font-bold leading-tight transition-colors cursor-pointer whitespace-nowrap shrink-0 before:absolute before:-inset-y-1.5 before:-inset-x-1 before:content-[''] ${
                    isT1Winner
                      ? "bg-black text-accent"
                      : "bg-warning hover:bg-yellow-400 text-black"
                  }`}
                >
                  <CrownIcon className={`h-3.5 w-3.5 shrink-0 ${isT1Winner ? "fill-current" : ""}`} />
                  <span>{isT1Winner ? "Won" : "Win"}</span>
                </button>
              </div>
              <div className="flex items-stretch gap-2.5">
                <div className="flex-1 min-w-0 space-y-2">
                  <FilterablePlayerSelect
                    ariaLabel={matchType === "singles" ? "Player 1" : "Team 1 Player 1"}
                    placeholder="Player 1"
                    value={t1p1}
                    onChange={(val) => onSelectPlayer("t1p1", val)}
                    options={getSlotOptions("t1p1")}
                    sizeVariant="sm"
                    dataTestId="select-team-1-player-1"
                  />

                  {hasT1P2 && (
                    <FilterablePlayerSelect
                      ariaLabel="Team 1 Player 2"
                      placeholder="Player 2"
                      value={t1p2}
                      onChange={(val) => onSelectPlayer("t1p2", val)}
                      options={getSlotOptions("t1p2")}
                      sizeVariant="sm"
                      dataTestId="select-team-1-player-2"
                    />
                  )}
                </div>
                <div className="w-20 sm:w-24 shrink-0 flex">
                  <input
                    id="open-play-t1-score"
                    type="number"
                    inputMode="numeric"
                    pattern="[0-9]*"
                    min="0"
                    placeholder="0"
                    value={t1Score}
                    onChange={(e) => onT1ScoreChange(e.target.value)}
                    aria-label={matchType === "singles" ? "Player 1 Score" : "Team 1 Score"}
                    className="w-full h-full min-h-[42px] px-2 rounded-2xl border-2 border-black bg-white font-mono font-black text-2xl sm:text-3xl text-center text-black placeholder:text-neutral-500 focus:outline-none focus:ring-2 focus:ring-black"
                  />
                </div>
              </div>
            </div>

            {/* Team 2 / Player 2 Block */}
            <div className="p-3 sm:p-3.5 bg-amber-100/60 border-2 border-black rounded-2xl space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-display text-lg sm:text-xl font-black uppercase tracking-wide text-black">
                  {matchType === "singles" ? "Player 2" : "Team 2"}
                </h3>
                <button
                  type="button"
                  onClick={() => onSelectWinner(2)}
                  aria-pressed={isT2Winner}
                  data-testid="team-2-winner-button"
                  aria-label={matchType === "singles" ? "Select Player 2 as Winner" : "Select Team 2 as Winner"}
                  className={`relative inline-flex min-h-8 py-1 items-center justify-center gap-1 px-2.5 rounded-lg border-[1.5px] border-black text-xs font-bold leading-tight transition-colors cursor-pointer whitespace-nowrap shrink-0 before:absolute before:-inset-y-1.5 before:-inset-x-1 before:content-[''] ${
                    isT2Winner
                      ? "bg-black text-accent"
                      : "bg-warning hover:bg-yellow-400 text-black"
                  }`}
                >
                  <CrownIcon className={`h-3.5 w-3.5 shrink-0 ${isT2Winner ? "fill-current" : ""}`} />
                  <span>{isT2Winner ? "Won" : "Win"}</span>
                </button>
              </div>
              <div className="flex items-stretch gap-2.5">
                <div className="flex-1 min-w-0 space-y-2">
                  <FilterablePlayerSelect
                    ariaLabel={matchType === "singles" ? "Player 2" : "Team 2 Player 1"}
                    placeholder={matchType === "singles" ? "Player 2" : "Player 1"}
                    value={t2p1}
                    onChange={(val) => onSelectPlayer("t2p1", val)}
                    options={getSlotOptions("t2p1")}
                    sizeVariant="sm"
                    dataTestId="select-team-2-player-1"
                  />

                  {hasT2P2 && (
                    <FilterablePlayerSelect
                      ariaLabel="Team 2 Player 2"
                      placeholder="Player 2"
                      value={t2p2}
                      onChange={(val) => onSelectPlayer("t2p2", val)}
                      options={getSlotOptions("t2p2")}
                      sizeVariant="sm"
                      dataTestId="select-team-2-player-2"
                    />
                  )}
                </div>
                <div className="w-20 sm:w-24 shrink-0 flex">
                  <input
                    id="open-play-t2-score"
                    type="number"
                    inputMode="numeric"
                    pattern="[0-9]*"
                    min="0"
                    placeholder="0"
                    value={t2Score}
                    onChange={(e) => onT2ScoreChange(e.target.value)}
                    aria-label={matchType === "singles" ? "Player 2 Score" : "Team 2 Score"}
                    className="w-full h-full min-h-[42px] px-2 rounded-2xl border-2 border-black bg-white font-mono font-black text-2xl sm:text-3xl text-center text-black placeholder:text-neutral-500 focus:outline-none focus:ring-2 focus:ring-black"
                  />
                </div>
              </div>
            </div>
          </div>

          <button
            type="submit"
            disabled={isSubmittingGame}
            data-testid="submit-game-button"
            className="w-full min-h-12 py-3.5 px-6 rounded-xl border-2 border-black bg-accent hover:bg-accent-hover text-black text-base font-black shadow-[3px_3px_0px_0px_#000] active:translate-x-0.5 active:translate-y-0.5 active:shadow-[1px_1px_0px_0px_#000] disabled:opacity-60 cursor-pointer touch-manipulation transition-[transform,background-color,box-shadow,border-color,color,opacity]"
          >
            {isSubmittingGame ? "Recording Game..." : isSessionActive ? "Record Game Result" : "Add Game Result"}
          </button>
        </form>
      )}
      {celebratePickleId && (
        <div className="pt-2">
          <PickleCelebration key={celebratePickleId} />
        </div>
      )}
    </section>
  );
}
