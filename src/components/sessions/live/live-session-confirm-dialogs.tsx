"use client";

import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { cancelMatchWarning, type MatchScoreEntry } from "@/components/results/results-entry";
import { endSessionWarning } from "@/components/groups/end-session-now-button";
import { editLineupWarning } from "@/lib/rounds/kept-lineup";
import type { MatchRecord } from "@/lib/domain/types";
import type { PendingRoundConfirm } from "./use-round-actions";

/** Asks before cancelling a live game. */
export function CancelMatchDialog({
  match,
  onClose,
  onConfirm,
}: {
  match: MatchScoreEntry | null;
  onClose: () => void;
  onConfirm: (matchId: string) => void;
}) {
  return (
    <ConfirmDialog
      isOpen={match !== null}
      onClose={onClose}
      onConfirm={() => {
        const matchId = match?.id;
        onClose();
        if (matchId) onConfirm(matchId);
      }}
      title={match ? `Cancel the Court ${match.courtNumber} game?` : "Cancel this game?"}
      description={match ? cancelMatchWarning(match) : ""}
      confirmText="Cancel match"
      cancelText="Keep match"
      confirmDataTestId="confirm-cancel-match"
    />
  );
}

/**
 * Asks before ending the session (listing games still in play), reshuffling or undoing the
 * round in progress, or editing a lineup that has saved scores.
 */
export function RoundConfirmDialog({
  pending,
  disabled,
  roundNumber,
  sessionType,
  inProgressMatches,
  teamNames,
  savedScores,
  pickupGames,
  onClose,
  onConfirm,
}: {
  pending: PendingRoundConfirm | null;
  disabled: boolean;
  roundNumber: number | undefined;
  sessionType: string | null;
  inProgressMatches: readonly MatchRecord[];
  teamNames: (match: MatchRecord) => { team1: string; team2: string };
  savedScores: number;
  pickupGames: number;
  onClose: () => void;
  onConfirm: () => void;
}) {
  const round = roundNumber ?? "";
  return (
    <ConfirmDialog
      isOpen={pending !== null}
      onClose={onClose}
      onConfirm={onConfirm}
      disabled={disabled}
      dataTestId={pending === "end" ? "end-session-dialog" : undefined}
      title={
        pending === "end"
          ? "End this session?"
          : pending === "reshuffle"
          ? `Reshuffle Round ${round}?`
          : pending === "editLineup"
          ? `Edit Round ${round} lineup?`
          : `Undo Round ${round}?`
      }
      description={
        pending === "end" ? (
          <div className="space-y-3">
            <p>{endSessionWarning(sessionType, inProgressMatches.length)}</p>
            {inProgressMatches.length > 0 && (
              <ul className="space-y-2 max-h-48 overflow-y-auto pr-1" data-testid="in-progress-match-list">
                {inProgressMatches.map((match) => {
                  const { team1, team2 } = teamNames(match);
                  return (
                    <li key={match.id} className="rounded-xl border-2 border-black bg-neutral-50 p-3 text-sm">
                      <span className="block font-bold text-black">Court {match.courtNumber}</span>
                      <span className="font-normal text-neutral-800">{team1} vs {team2}</span>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        ) : pending === "reshuffle" ? (
          "Everyone gets new matchups, and any scores entered for this round are cleared."
        ) : pending === "editLineup" ? (
          editLineupWarning(savedScores, pickupGames)
        ) : (
          `This removes Round ${round} and its results, and recalculates everyone's ratings.`
        )
      }
      confirmText={
        pending === "end" ? "End session" : pending === "reshuffle" ? "Reshuffle" : pending === "editLineup" ? "Edit lineup" : "Undo round"
      }
      cancelText={pending === "end" ? "Keep playing" : pending === "reshuffle" || pending === "editLineup" ? "Keep matchups" : "Keep round"}
      confirmDataTestId={
        pending === "end"
          ? "confirm-end-session-button"
          : pending === "reshuffle"
          ? "confirm-reshuffle-round-button"
          : pending === "editLineup"
          ? "confirm-edit-lineup-button"
          : "confirm-undo-round-button"
      }
      cancelDataTestId={pending === "end" ? "cancel-end-session-button" : undefined}
    />
  );
}
