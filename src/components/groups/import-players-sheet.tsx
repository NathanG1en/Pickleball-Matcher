"use client";

import type { PlayerRecord } from "@/lib/domain/types";
import { BottomSheet } from "@/components/ui/bottom-sheet";
import { ImportPlayersPanel } from "./import-players-panel";

export interface ImportPlayersSheetProps {
  readonly isOpen: boolean;
  readonly onClose: () => void;
  readonly groupId: string;
  readonly existingPlayers: readonly PlayerRecord[];
  readonly onImported: (added: readonly PlayerRecord[], summaryMessage: string) => void;
}

export function ImportPlayersSheet({
  isOpen,
  onClose,
  groupId,
  existingPlayers,
  onImported,
}: ImportPlayersSheetProps) {
  return (
    <BottomSheet
      isOpen={isOpen}
      onClose={onClose}
      ariaLabel="Import players"
      closeButtonAriaLabel="Close import players dialog"
      dataTestId="import-players-sheet"
    >
      <div className="pr-14">
        <h2 className="font-display text-xl sm:text-2xl font-black uppercase text-black leading-none">
          Import Players
        </h2>
        <p className="text-xs font-bold text-neutral-600 mt-1">
          Paste a list, copy from another group, or upload a CSV.
        </p>
      </div>
      <ImportPlayersPanel
        groupId={groupId}
        existingPlayers={existingPlayers}
        onImported={onImported}
      />
    </BottomSheet>
  );
}
