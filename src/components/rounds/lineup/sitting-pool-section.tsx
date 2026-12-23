"use client";

import { ArrowDownToLineIcon } from "@/components/ui/icons";
import { PlayCountPanel } from "@/components/sessions/play-count-panel";
import type { PlayCountRow } from "@/lib/sessions/play-count";
import { LineupPlayerChip } from "./lineup-player-chip";
import type { LineupEditor } from "./use-lineup-editor";
import type { LineupInteraction } from "./use-lineup-interaction";

/** The players sitting out this round, a drop zone while the lineup is unlocked. */
export function SittingPoolSection({
  editor,
  interaction,
  nameFor,
  playCountRows,
  playerNames,
  currentViewerPlayerId,
}: {
  editor: LineupEditor;
  interaction: LineupInteraction;
  nameFor: (playerId: string) => string;
  playCountRows?: readonly PlayCountRow[];
  playerNames: Record<string, string>;
  currentViewerPlayerId: string | null;
}) {
  const { isUnlocked, selectedPlayerId, activeDropZone } = interaction;
  const { sitting } = editor;
  return (
    <section
      className={`bg-surface border-2 border-black rounded-2xl p-4 sm:p-5 transition-colors ${
        activeDropZone === "sitting-pool" ? "bg-amber-50 ring-2 ring-black" : ""
      }`}
      {...interaction.dropZoneHandlers("sitting-pool", editor.bench)}
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3 pb-2.5 border-b border-divider">
        <div>
          <h2 className="font-display text-xl sm:text-2xl font-black uppercase text-black">
            Sitting this round ({sitting.length})
          </h2>
          <p className="text-xs font-semibold text-neutral-600 mt-0.5">
            {isUnlocked
              ? "Drag players here to sit out, or drag sitting players to an active court."
              : "These players are taking a break and will have highest priority next round."}
          </p>
        </div>

        {/* Quick Drop Zone button for tap mode */}
        {isUnlocked && selectedPlayerId && !sitting.includes(selectedPlayerId) && (
          <button
            type="button"
            onClick={interaction.benchSelected}
            className="min-h-10 sm:min-h-11 px-3 py-1.5 rounded-xl bg-team-2 border-2 border-black font-bold text-sm text-black shadow-[2px_2px_0px_0px_#000]"
          >
            Move {nameFor(selectedPlayerId)} to Sitting
          </button>
        )}
      </div>

      {/* Sitting Drop Zone Callout when dragging */}
      {isUnlocked && (
        <div
          className={`mb-3 p-3 rounded-xl border-[1.5px] border-dashed border-black text-center text-xs font-bold transition-[transform,background-color,box-shadow,border-color,color,opacity] flex items-center justify-center gap-1.5 ${
            activeDropZone === "sitting-pool"
              ? "bg-team-2 scale-[1.01]"
              : "bg-neutral-50 text-neutral-600"
          }`}
        >
          <ArrowDownToLineIcon className="h-4 w-4 shrink-0" />
          <span>Drag players here to sit out (or tap player, then tap here)</span>
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        {sitting.map((id) => (
          <LineupPlayerChip key={id} playerId={id} name={nameFor(id)} variant="sitting" interaction={interaction} />
        ))}
        {sitting.length === 0 && (
          <span className="text-xs font-bold text-neutral-600 italic py-1">
            No players sitting this round.
          </span>
        )}
      </div>

      {playCountRows && playCountRows.length > 0 && (
        <div className="mt-4 pt-3 border-t border-divider">
          <PlayCountPanel
            rows={playCountRows}
            playerNames={playerNames}
            viewerPlayerId={currentViewerPlayerId}
          />
        </div>
      )}
    </section>
  );
}
