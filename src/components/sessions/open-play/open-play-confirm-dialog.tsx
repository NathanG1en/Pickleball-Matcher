"use client";

import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { endSessionWarning } from "@/components/groups/end-session-now-button";
import type { PendingOpenPlayConfirm } from "./use-open-play-game-actions";

/** The one confirmation dialog, for ending the session or deleting a game. */
export function OpenPlayConfirmDialog({
  pending,
  disabled,
  onClose,
  onConfirm,
}: {
  pending: PendingOpenPlayConfirm | null;
  disabled: boolean;
  onClose: () => void;
  onConfirm: () => void;
}) {
  const isEnd = pending?.kind === "end";
  return (
    <ConfirmDialog
      isOpen={pending !== null}
      onClose={onClose}
      onConfirm={onConfirm}
      disabled={disabled}
      dataTestId={isEnd ? "end-session-dialog" : "delete-game-dialog"}
      title={isEnd ? "End this session?" : "Delete this game?"}
      description={
        isEnd ? endSessionWarning("open_play", 0) : "The result is removed from this session and from everyone's stats."
      }
      confirmText={isEnd ? "End session" : "Delete game"}
      cancelText={isEnd ? "Keep playing" : "Keep game"}
      confirmDataTestId={isEnd ? "confirm-end-session-button" : "confirm-delete-game-button"}
      cancelDataTestId={isEnd ? "cancel-end-session-button" : undefined}
    />
  );
}
