import React from "react";

import { ClientTime } from "@/components/ui/client-date-time";
import { PencilIcon } from "@/components/ui/icons";
import { CompletedMatchTeamRow } from "@/components/sessions/session-summary-parts";
import { dismissDuplicateWarning } from "@/lib/storage/dismissed-duplicates";
import type { OpenPlayGame } from "@/lib/open-play/open-play-games";
import type { PotentialDuplicatePair } from "@/lib/sessions/duplicate-games";
import { toTitleCase } from "@/lib/utils/format-name";

export interface OpenPlayGameCardProps {
  readonly match: OpenPlayGame;
  readonly gameNumber: number;
  readonly sessionId: string;
  readonly isOrganizer: boolean;
  readonly isHost: boolean;
  readonly canEditOrDelete: boolean;
  readonly currentViewerPlayerId: string | null;
  readonly duplicateMatchPairs: ReadonlyMap<string, PotentialDuplicatePair>;
  readonly dismissedDuplicates: ReadonlySet<string>;
  readonly onEdit: (match: OpenPlayGame) => void;
  readonly onDelete: (matchId: string) => void;
}

/** One recorded game: its sides and score, a duplicate warning for organizers, and edit and delete. */
export function OpenPlayGameCard({
  match: m,
  gameNumber,
  sessionId,
  isOrganizer,
  isHost,
  canEditOrDelete,
  currentViewerPlayerId,
  duplicateMatchPairs,
  dismissedDuplicates,
  onEdit,
  onDelete,
}: OpenPlayGameCardProps) {
  const isT1Winner = (m.team1Score ?? 0) > (m.team2Score ?? 0);
  const isCompleted = m.status === "completed";
  const isCancelled = m.status === "cancelled";

    const isOrganizerOrHost = isOrganizer || isHost;
    const dupInfo = duplicateMatchPairs.get(m.id);
    const isDismissed =
      dupInfo &&
      (dismissedDuplicates.has(m.id) ||
        dismissedDuplicates.has(dupInfo.otherMatchId));
    const showDuplicateAlert =
      isOrganizerOrHost && Boolean(dupInfo) && !isDismissed;

    if (isCancelled) {
      return (
        <article
              className="px-3.5 py-2.5 rounded-xl bg-neutral-100 border-2 border-black/20 text-xs font-bold text-neutral-600 flex items-center justify-between gap-2"
        >
          <span>Game {gameNumber} — Deleted</span>
        </article>
      );
    }

      const isT2Winner = isCompleted && (m.team2Score ?? 0) > (m.team1Score ?? 0);
      const t1Won = isCompleted && isT1Winner;
      const t1Players = m.team1PlayerIds.map((id, playerIdx) => ({
        id,
        name: toTitleCase(m.team1Names[playerIdx] ?? id),
      }));
      const t2Players = m.team2PlayerIds.map((id, playerIdx) => ({
        id,
        name: toTitleCase(m.team2Names[playerIdx] ?? id),
      }));

      return (
        <article
              className="p-3.5 rounded-2xl bg-white border-2 border-black text-xs space-y-2.5"
        >
          {showDuplicateAlert && dupInfo && (
            <div
              role="alert"
              data-testid={`duplicate-warning-${m.id}`}
              className="p-2.5 bg-amber-50 border-2 border-amber-400 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs font-bold text-amber-900"
            >
              <div className="flex items-center gap-1.5 flex-wrap">
                <span aria-hidden="true">⚠️</span>
                <span>
                  <strong>Potential duplicate:</strong> Matches Game {dupInfo.duplicateOfGameNumber} with the same players and score.
                </span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() =>
                    dismissDuplicateWarning(sessionId, m.id, dupInfo.otherMatchId)
                  }
                  data-testid={`dismiss-duplicate-button-${m.id}`}
                  className="px-2.5 py-1 rounded-lg border-2 border-black bg-white hover:bg-neutral-100 text-xs font-bold shadow-[1px_1px_0px_0px_#000] cursor-pointer"
                >
                  Dismiss
                </button>
              </div>
            </div>
          )}

          <div className="flex items-center justify-between gap-2">
            <span className="font-black text-black">Game {gameNumber}</span>
            <div className="flex items-center gap-2 shrink-0">
              {isCompleted && m.completedAt ? (
                <ClientTime date={m.completedAt} className="text-[11px] font-bold text-neutral-500" />
              ) : !isCompleted ? (
                <span className="text-[11px] font-black text-neutral-600">In Play</span>
              ) : null}
              {canEditOrDelete && isCompleted && (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onEdit(m)}
                    data-testid={`edit-game-button-${m.id}`}
                    aria-label="Edit"
                    title="Edit"
                    className="relative inline-flex h-8 w-8 items-center justify-center text-neutral-600 hover:text-black hover:bg-black/5 rounded-lg transition-colors cursor-pointer touch-manipulation before:absolute before:-inset-1.5 before:content-['']"
                  >
                    <PencilIcon className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onDelete(m.id)}
                    data-testid={`delete-game-button-${m.id}`}
                    className="relative min-h-8 px-2 py-1 text-xs font-bold text-red-700 hover:underline cursor-pointer touch-manipulation before:absolute before:-inset-y-1.5 before:-inset-x-0.5 before:content-['']"
                  >
                    Delete
                  </button>
                </div>
              )}
            </div>
          </div>

          <div className="space-y-1.5">
            <CompletedMatchTeamRow
              players={t1Players}
              viewerPlayerId={currentViewerPlayerId}
              fallbackLabel="Team 1"
              score={m.team1Score ?? 0}
              isWinner={t1Won}
            />
            <CompletedMatchTeamRow
              players={t2Players}
              viewerPlayerId={currentViewerPlayerId}
              fallbackLabel="Team 2"
              score={m.team2Score ?? 0}
              isWinner={isT2Winner}
            />
          </div>
    </article>
  );
}
