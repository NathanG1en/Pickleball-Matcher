import React from "react";

import { FilterablePlayerSelect, type FilterablePlayerOption } from "@/components/groups/filterable-player-select";
import { ClientTime } from "@/components/ui/client-date-time";
import type { OpenPlayGame } from "@/lib/open-play/open-play-games";
import type { GameSlot, OpenPlayMatchType } from "@/components/sessions/open-play/submit-game-card";

export interface OpenPlayGameEditFormProps {
  readonly match: OpenPlayGame;
  readonly gameNumber: number;
  readonly editMatchType: OpenPlayMatchType;
  readonly editT1p1: string;
  readonly editT1p2: string;
  readonly editT2p1: string;
  readonly editT2p2: string;
  readonly editHasT1P2: boolean;
  readonly editHasT2P2: boolean;
  readonly editT1Score: string;
  readonly editT2Score: string;
  readonly isSavingEdit: boolean;
  readonly getSlotOptions: (slot: GameSlot) => readonly FilterablePlayerOption[];
  readonly onPickDoubles: () => void;
  readonly onPickSingles: () => void;
  readonly onPick2v1: () => void;
  readonly onSelectPlayer: (slot: GameSlot, playerId: string) => void;
  readonly onT1ScoreChange: (value: string) => void;
  readonly onT2ScoreChange: (value: string) => void;
  readonly onSubmit: (e: React.FormEvent) => void;
  readonly onCancel: () => void;
}

/** A recorded game opened for editing: its format, players and scores. */
export function OpenPlayGameEditForm({
  match: m,
  gameNumber,
  editMatchType,
  editT1p1,
  editT1p2,
  editT2p1,
  editT2p2,
  editHasT1P2,
  editHasT2P2,
  editT1Score,
  editT2Score,
  isSavingEdit,
  getSlotOptions,
  onPickDoubles,
  onPickSingles,
  onPick2v1,
  onSelectPlayer,
  onT1ScoreChange,
  onT2ScoreChange,
  onSubmit,
  onCancel,
}: OpenPlayGameEditFormProps) {
  return (
    <form
      onSubmit={onSubmit}
      data-testid={`edit-game-form-${m.id}`}
      className="p-4 bg-surface border-2 border-black rounded-2xl space-y-4"
    >
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-xs font-bold text-black">
            Edit Game {gameNumber}
          </span>
          {m.completedAt && (
            <span className="text-xs font-bold text-neutral-600 flex items-center gap-1">
              <span>•</span>
              <ClientTime date={m.completedAt} />
            </span>
          )}
        </div>
        {/* ui-audit-ignore-next-line: interactive match-type toggle group */}
        <div className="flex border-2 border-black rounded-xl overflow-hidden shadow-[1px_1px_0px_0px_#000] shrink-0">
          <button
            type="button"
            onClick={onPickDoubles}
            className={`py-0.5 px-2 text-xs sm:text-xs font-bold whitespace-nowrap cursor-pointer ${
              editMatchType === "doubles" ? "bg-accent text-black" : "bg-white text-neutral-600"
            }`}
          >
            Doubles
          </button>
          <button
            type="button"
            onClick={onPickSingles}
            className={`py-0.5 px-2 text-xs sm:text-xs font-bold border-l-2 border-black whitespace-nowrap cursor-pointer ${
              editMatchType === "singles" ? "bg-accent text-black" : "bg-white text-neutral-600"
            }`}
          >
            Singles
          </button>
          <button
            type="button"
            onClick={onPick2v1}
            className={`py-0.5 px-2 text-xs sm:text-xs font-bold border-l-2 border-black whitespace-nowrap cursor-pointer ${
              editMatchType === "2v1" ? "bg-accent text-black" : "bg-white text-neutral-600"
            }`}
          >
            2v1
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {/* Team 1 / Player 1 */}
        <div className="p-3 bg-accent/20 border-2 border-black rounded-xl space-y-2">
          <span className="text-xs font-bold text-black block">
            {editMatchType === "singles" ? "Player 1" : "Team 1"}
          </span>
          <FilterablePlayerSelect
            ariaLabel={editMatchType === "singles" ? "Edit Player 1" : "Edit Team 1 Player 1"}
            placeholder="Select Player 1..."
            value={editT1p1}
            onChange={(val) => onSelectPlayer("t1p1", val)}
            options={getSlotOptions("t1p1")}
            sizeVariant="sm"
            dataTestId={`select-edit-team-1-player-1-${m.id}`}
          />
          {editHasT1P2 && (
            <FilterablePlayerSelect
              ariaLabel="Edit Team 1 Player 2"
              placeholder="Select Player 2..."
              value={editT1p2}
              onChange={(val) => onSelectPlayer("t1p2", val)}
              options={getSlotOptions("t1p2")}
              sizeVariant="sm"
              dataTestId={`select-edit-team-1-player-2-${m.id}`}
            />
          )}
          <div>
            <label className="block text-xs font-bold text-black mb-0.5">Score</label>
            <input
              type="number"
              inputMode="numeric"
              pattern="[0-9]*"
              min="0"
              aria-label={editMatchType === "singles" ? "Edit Player 1 Score" : "Edit Team 1 Score"}
              value={editT1Score}
              onChange={(e) => onT1ScoreChange(e.target.value)}
              className="w-full p-1.5 rounded-lg border-2 border-black bg-white font-mono font-black text-center text-base"
            />
          </div>
        </div>

        {/* Team 2 / Player 2 */}
        <div className="p-3 bg-warning/20 border-2 border-black rounded-xl space-y-2">
          <span className="text-xs font-bold text-black block">
            {editMatchType === "singles" ? "Player 2" : "Team 2"}
          </span>
          <FilterablePlayerSelect
            ariaLabel={editMatchType === "singles" ? "Edit Player 2" : "Edit Team 2 Player 1"}
            placeholder={editMatchType === "singles" ? "Select Player 2..." : "Select Player 1..."}
            value={editT2p1}
            onChange={(val) => onSelectPlayer("t2p1", val)}
            options={getSlotOptions("t2p1")}
            sizeVariant="sm"
            dataTestId={`select-edit-team-2-player-1-${m.id}`}
          />
          {editHasT2P2 && (
            <FilterablePlayerSelect
              ariaLabel="Edit Team 2 Player 2"
              placeholder="Select Player 2..."
              value={editT2p2}
              onChange={(val) => onSelectPlayer("t2p2", val)}
              options={getSlotOptions("t2p2")}
              sizeVariant="sm"
              dataTestId={`select-edit-team-2-player-2-${m.id}`}
            />
          )}
          <div>
            <label className="block text-xs font-bold text-black mb-0.5">Score</label>
            <input
              type="number"
              inputMode="numeric"
              pattern="[0-9]*"
              min="0"
              aria-label={editMatchType === "singles" ? "Edit Player 2 Score" : "Edit Team 2 Score"}
              value={editT2Score}
              onChange={(e) => onT2ScoreChange(e.target.value)}
              className="w-full p-1.5 rounded-lg border-2 border-black bg-white font-mono font-black text-center text-base"
            />
          </div>
        </div>
      </div>

      <div className="flex items-center justify-end gap-2 pt-1">
        <button
          type="button"
          onClick={onCancel}
          disabled={isSavingEdit}
          data-testid={`cancel-edit-game-button-${m.id}`}
          className="py-1 px-3 rounded-xl border-2 border-black bg-white hover:bg-neutral-100 text-sm font-bold cursor-pointer"
        >
          Cancel
        </button>
        <button
          type="submit"
          disabled={isSavingEdit}
          data-testid={`save-edit-game-button-${m.id}`}
          className="py-1 px-4 rounded-xl border-2 border-black bg-black text-white hover:bg-neutral-900 text-sm font-bold shadow-[2px_2px_0px_0px_#000] disabled:opacity-60 cursor-pointer"
        >
          {isSavingEdit ? "Saving..." : "Save Changes"}
        </button>
      </div>
    </form>
  );
}
