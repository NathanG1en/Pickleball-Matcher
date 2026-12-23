"use client";

import { BottomSheet } from "@/components/ui/bottom-sheet";
import { ImportPlayersPanel } from "@/components/groups/import-players-panel";
import type { PlayerRecord } from "@/lib/domain/types";

/** The organizer's Import Players sheet; imported players are checked in. */
export function OpenPlayImportSheet({
  isOpen,
  onClose,
  groupId,
  sessionId,
  existingPlayers,
  sessionPlayerIds,
  onImported,
}: {
  isOpen: boolean;
  onClose: () => void;
  groupId: string;
  sessionId: string;
  existingPlayers: readonly PlayerRecord[];
  sessionPlayerIds: ReadonlySet<string>;
  onImported: (importedPlayers: readonly PlayerRecord[], summaryMessage: string) => void;
}) {
  return (
    <BottomSheet
      isOpen={isOpen}
      onClose={onClose}
      ariaLabel="Import players"
      closeButtonAriaLabel="Close import players dialog"
      dataTestId="session-import-players-sheet"
    >
      <div className="pr-14">
        <h2 className="font-display text-xl sm:text-2xl font-black uppercase text-black leading-none">
          Import Players
        </h2>
        <p className="text-xs font-bold text-neutral-600 mt-1">
          Paste a list, copy from another group, or upload a CSV to add players to this session.
        </p>
      </div>
      <ImportPlayersPanel
        groupId={groupId}
        sessionId={sessionId}
        existingPlayers={existingPlayers}
        sessionPlayerIds={sessionPlayerIds}
        onImported={onImported}
      />
    </BottomSheet>
  );
}
