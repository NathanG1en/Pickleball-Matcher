"use client";

import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";

function DontAskAgainCheckbox({ checked, onChange }: { checked: boolean; onChange: (checked: boolean) => void }) {
  return (
    <label className="inline-flex items-center gap-2 text-xs font-bold text-neutral-600 cursor-pointer select-none">
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="h-4 w-4 rounded border-2 border-black accent-black focus:ring-0 cursor-pointer"
      />
      <span>Don&apos;t ask me again</span>
    </label>
  );
}

/** Asks before unlocking the suggested lineup for hand edits. */
export function UnlockLineupModal({
  isOpen,
  onClose,
  dontAskAgain,
  onDontAskAgainChange,
  onUnlock,
}: {
  isOpen: boolean;
  onClose: () => void;
  dontAskAgain: boolean;
  onDontAskAgainChange: (checked: boolean) => void;
  onUnlock: () => void;
}) {
  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      size="sm"
      role="alertdialog"
      showCloseButton={false}
    >
      <div className="space-y-4">
        <h3 className="font-display text-2xl font-black uppercase tracking-tight text-black">
          Edit Lineup Manually?
        </h3>
        <p className="text-sm font-bold text-neutral-700">
          This will override the suggested matchups for this round.
        </p>
        <DontAskAgainCheckbox checked={dontAskAgain} onChange={onDontAskAgainChange} />
        <div className="flex gap-3 justify-end pt-1">
          <Button
            type="button"
            variant="outline"
            onClick={onClose}
            className="text-sm"
          >
            Cancel
          </Button>
          <Button
            type="button"
            variant="primary"
            onClick={onUnlock}
            className="text-sm bg-accent text-black hover:bg-accent-hover"
          >
            Unlock
          </Button>
        </div>
      </div>
    </Modal>
  );
}

/** Confirms starting the round, and says how many hand edits it carries. */
export function StartRoundConfirmModal({
  isOpen,
  onClose,
  roundNumber,
  hasModifications,
  modificationCount,
  dontAskAgain,
  onDontAskAgainChange,
  onResetLineup,
  onConfirm,
  confirmDisabled,
}: {
  isOpen: boolean;
  onClose: () => void;
  roundNumber: number;
  hasModifications: boolean;
  modificationCount: number;
  dontAskAgain: boolean;
  onDontAskAgainChange: (checked: boolean) => void;
  onResetLineup: () => void;
  onConfirm: () => void;
  confirmDisabled: boolean;
}) {
  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      size="sm"
      role="alertdialog"
      showCloseButton={false}
    >
      <div className="space-y-4">
        <h3 className="font-display text-2xl font-black uppercase tracking-tight text-black">
          {hasModifications ? "Start Custom Lineup?" : `Start Round ${roundNumber}?`}
        </h3>
        <p className="text-sm font-bold text-neutral-700">
          {hasModifications
            ? `You made ${modificationCount} manual ${modificationCount === 1 ? "swap" : "swaps"} to the suggested matchups.`
            : `Court assignments and sitting players will lock in for Round ${roundNumber}.`}
        </p>
        {hasModifications && (
          <DontAskAgainCheckbox checked={dontAskAgain} onChange={onDontAskAgainChange} />
        )}
        <div className="flex flex-wrap gap-2 justify-end pt-1">
          <Button
            type="button"
            variant="outline"
            onClick={onClose}
            className="text-sm"
          >
            Cancel
          </Button>
          {hasModifications && (
            <Button
              type="button"
              variant="outline"
              onClick={onResetLineup}
              className="text-sm"
            >
              Reset Lineup
            </Button>
          )}
          <Button
            type="button"
            variant="primary"
            onClick={onConfirm}
            disabled={confirmDisabled}
            className="text-sm"
          >
            Confirm &amp; Start
          </Button>
        </div>
      </div>
    </Modal>
  );
}
