import React from "react";

import { useArrivals } from "@/components/moments/use-arrivals";
import { ShowMoreToggle } from "@/components/ui/show-more-toggle";
import { UserPlusIcon, XIcon } from "@/components/ui/icons";
import { formatDupr } from "@/lib/domain/rating-display";
import type { PlayerRecord } from "@/lib/domain/types";

export interface CheckedInPlayersSectionProps {
  readonly isSessionActive: boolean;
  readonly canRevise: boolean;
  readonly isOrganizer: boolean;
  readonly checkedInCount: number;
  /** The chips shown: the viewer first, capped to a few rows unless expanded. */
  readonly visibleChipPlayers: readonly PlayerRecord[];
  readonly viewerPlayerId: string | null;
  readonly canViewPlayerRating: (player: PlayerRecord) => boolean;
  readonly chipsRef: React.RefObject<HTMLDivElement | null>;
  readonly chipOverflowed: boolean;
  readonly chipsExpanded: boolean;
  readonly onToggleChips: () => void;
  readonly onOpenAddSheet: () => void;
  readonly onRemovePlayer: (playerId: string) => void;
}

/** Who is checked in, as chips, with the Add button and (for organizers) remove buttons. */
export function CheckedInPlayersSection({
  isSessionActive,
  canRevise,
  isOrganizer,
  checkedInCount,
  visibleChipPlayers,
  viewerPlayerId,
  canViewPlayerRating,
  chipsRef,
  chipOverflowed,
  chipsExpanded,
  onToggleChips,
  onOpenAddSheet,
  onRemovePlayer,
}: CheckedInPlayersSectionProps) {
  useArrivals(chipsRef, checkedInCount);
  return (
    <section
      data-testid="checked-in-players-box"
      className={
        isSessionActive
          ? `bg-surface border-2 border-black rounded-2xl p-5 sm:p-6 space-y-4 ${
              !(isSessionActive || canRevise) ? "lg:col-span-2" : ""
            }`
          : "space-y-3 pt-4 border-t-2 border-black/10"
      }
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          {/* <div className="h-8 w-8 flex items-center justify-center rounded-xl border-2 border-black bg-accent shrink-0">
            <UsersIcon className="h-4 w-4 text-black" />
          </div> */}
          <h2 className="font-display text-xl sm:text-2xl font-black uppercase text-black">
            Checked-in Players ({checkedInCount})
          </h2>
        </div>
        {(isSessionActive || canRevise) && (
          <button
            type="button"
            onClick={onOpenAddSheet}
            data-testid="open-add-player-sheet-button"
            aria-label="Add player or guest"
            className="shrink-0 inline-flex items-center gap-1 rounded-xl border-2 border-black bg-accent hover:bg-accent-hover px-3 py-1.5 text-xs sm:text-sm font-black text-black shadow-[2px_2px_0px_0px_#000] active:translate-x-0.5 active:translate-y-0.5 active:shadow-none transition-[transform,background-color,box-shadow] cursor-pointer touch-manipulation"
          >
            <UserPlusIcon className="h-3.5 w-3.5 shrink-0" />
            Add
          </button>
        )}
      </div>

      <div
        data-testid="checked-in-players-drawer"
        className="space-y-2 pt-2 border-t-2 border-neutral-200"
      >
        {checkedInCount === 0 ? (
          <p className="text-xs font-bold text-neutral-600 italic py-1">
            No players yet. Tap + Add to check in.
          </p>
        ) : (
          <div
            ref={chipsRef}
            className="relative flex flex-wrap items-center gap-2"
            data-testid="open-play-attendees"
            id="open-play-attendees"
          >
            {visibleChipPlayers.map((p) => {
              const isViewer = p.id === viewerPlayerId;
              return (
                <div
                  key={p.id}
                  data-chip={p.id}
                  className={`inline-flex items-center gap-1.5 pl-3 pr-3 py-1 rounded-full border-2 border-black text-sm leading-none ${
                    isViewer ? "bg-accent" : "bg-white"
                  }`}
                >
                  <span className="font-black text-black">{p.name}</span>
                  {canViewPlayerRating(p) && (
                    <span className="text-xs font-bold text-neutral-600 tabular-nums">{formatDupr(p.rating)}</span>
                  )}
                  {isViewer && (
                    <span className="text-xs font-black bg-black text-white px-2 py-1 rounded-full leading-none">You</span>
                  )}
                  {isSessionActive && isOrganizer && !isViewer && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onRemovePlayer(p.id);
                      }}
                      title="Remove from session"
                      aria-label={`Remove ${p.name} from session`}
                      className="relative -mr-1 inline-flex h-5 w-5 items-center justify-center rounded-full text-neutral-500 hover:text-black cursor-pointer touch-manipulation before:absolute before:-inset-2 before:content-['']"
                    >
                      <XIcon className="h-3.5 w-3.5 stroke-[3]" aria-hidden="true" />
                    </button>
                  )}
                </div>
              );
            })}
            {chipOverflowed && (
              <span data-chip-toggle className="inline-flex">
                <ShowMoreToggle
                  expanded={chipsExpanded}
                  onToggle={onToggleChips}
                  collapsedLabel={`+${checkedInCount - visibleChipPlayers.length} more`}
                  ariaControls="open-play-attendees"
                  testId="toggle-checked-in-overflow"
                />
              </span>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
