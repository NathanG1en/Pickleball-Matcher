"use client";

import React from "react";
import { CompletedMatchTeamRow } from "@/components/sessions/session-summary-parts";
import { Badge, Button } from "@/components/ui";
import { ClientTime } from "@/components/ui/client-date-time";
import { PencilIcon } from "@/components/ui/icons";
import type { StartedRoundRecord } from "@/lib/domain/types";
import { formatElapsed } from "@/lib/sessions/session-stats";
import { toTitleCase } from "@/lib/utils/format-name";

export interface HistoricalScores {
  readonly team1: string;
  readonly team2: string;
}

export interface HistoricalMatchCardProps {
  readonly round: StartedRoundRecord;
  readonly match: StartedRoundRecord["matches"][number];
  /** Courts numbered above this are pickup games. */
  readonly courtCount: number;
  readonly playerNames: Readonly<Record<string, string>>;
  readonly currentViewerPlayerId: string | null;
  readonly canManage: boolean;
  /** A completed session's score may be revised by someone who cannot manage it. */
  readonly canRevise: boolean;
  readonly isPending: boolean;
  /** This match's score is open for editing, with the draft below. */
  readonly isEditing: boolean;
  readonly scores: HistoricalScores;
  readonly onScoresChange: React.Dispatch<React.SetStateAction<HistoricalScores>>;
  readonly onStartEdit: () => void;
  readonly onSave: () => void;
  readonly onCancelMatch: () => void;
  readonly onClose: () => void;
}

/** A finished, cancelled or in-play match in a round's history, with its score editor. */
export function HistoricalMatchCard({
  round,
  match,
  courtCount,
  playerNames,
  currentViewerPlayerId,
  canManage,
  canRevise,
  isPending,
  isEditing,
  scores,
  onScoresChange,
  onStartEdit,
  onSave,
  onCancelMatch,
  onClose,
}: HistoricalMatchCardProps) {
  const t1 = (round.matchPlayers ?? [])
    .filter((mp) => mp.matchId === match.id && mp.team === 1)
    .map((mp) => ({
      id: mp.playerId,
      name: toTitleCase(playerNames[mp.playerId] ?? mp.playerId),
    }));
  const t2 = (round.matchPlayers ?? [])
    .filter((mp) => mp.matchId === match.id && mp.team === 2)
    .map((mp) => ({
      id: mp.playerId,
      name: toTitleCase(playerNames[mp.playerId] ?? mp.playerId),
    }));
  const isT1Winner =
    match.team1Score !== null &&
    match.team2Score !== null &&
    match.team1Score > match.team2Score;
  const isT2Winner =
    match.team1Score !== null &&
    match.team2Score !== null &&
    match.team2Score > match.team1Score;

  const matchEndAt = match.completedAt ?? round.round.completedAt;
  const matchDurationStr = round.round.startedAt && matchEndAt ? formatElapsed(round.round.startedAt, matchEndAt) : null;

  if (match.status === "cancelled" && !isEditing) {
    return (
      <div
        className="px-3.5 py-2.5 rounded-xl bg-neutral-100 border-2 border-black/20 text-xs font-bold text-neutral-600 flex items-center justify-between gap-2"
        data-testid={`completed-match-${match.id}`}
      >
        <span>
          Court {match.courtNumber}
          {match.courtNumber > courtCount ? " · Pickup" : ""}
          {" — Cancelled"}
        </span>
        {canManage && (
          <button
            type="button"
            aria-label="Edit Result"
            title="Edit Result"
            onClick={onStartEdit}
            className="p-1 text-neutral-500 hover:text-black rounded-lg transition-colors cursor-pointer shrink-0"
          >
            <PencilIcon className="h-3.5 w-3.5" />
          </button>
        )}
      </div>
    );
  }

  return (
    <div
      className="p-3.5 rounded-2xl bg-white border-2 border-black text-xs space-y-2.5"
      data-testid={`completed-match-${match.id}`}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <span className="font-black text-black">Court {match.courtNumber}</span>
          {match.courtNumber > courtCount && (
            <Badge variant="muted" className="text-[10px] py-0 px-1.5">
              Pickup
            </Badge>
          )}
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {match.status === "completed" && (round.round.startedAt || matchEndAt) ? (
            <span className="text-[11px] font-bold text-neutral-500">
              {round.round.startedAt && <ClientTime date={round.round.startedAt} />}
              {round.round.startedAt && matchEndAt && " – "}
              {matchEndAt && <ClientTime date={matchEndAt} />}
              {matchDurationStr && ` · ${matchDurationStr}`}
            </span>
          ) : match.status !== "completed" ? (
            <span className="text-[11px] font-black text-neutral-600">
              In Play
            </span>
          ) : null}
          {(canManage || canRevise) && !isEditing && (
            <button
              type="button"
              aria-label="Edit Result"
              title="Edit Result"
              onClick={onStartEdit}
              className="p-1 text-neutral-600 hover:text-black hover:bg-black/5 rounded-lg transition-colors cursor-pointer"
            >
              <PencilIcon className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      <div className="space-y-1.5">
        <CompletedMatchTeamRow
          players={t1}
          viewerPlayerId={currentViewerPlayerId}
          fallbackLabel="Team 1"
          score={match.team1Score ?? 0}
          isWinner={isT1Winner}
        />
        <CompletedMatchTeamRow
          players={t2}
          viewerPlayerId={currentViewerPlayerId}
          fallbackLabel="Team 2"
          score={match.team2Score ?? 0}
          isWinner={isT2Winner}
        />
      </div>

      {isEditing && (
        <div className="pt-2 border-t-2 border-neutral-100 flex flex-wrap items-center gap-2">
          <input
            type="number"
            inputMode="numeric"
            pattern="[0-9]*"
            min={0}
            value={scores.team1}
            onChange={(e) => onScoresChange((prev) => ({ ...prev, team1: e.target.value }))}
            placeholder="T1"
            className="w-16 bg-white border-2 border-black rounded-lg px-2 py-1 text-black font-black text-center text-base shadow-[1px_1px_0px_0px_#000]"
          />
          <span className="font-black text-black">–</span>
          <input
            type="number"
            inputMode="numeric"
            pattern="[0-9]*"
            min={0}
            value={scores.team2}
            onChange={(e) => onScoresChange((prev) => ({ ...prev, team2: e.target.value }))}
            placeholder="T2"
            className="w-16 bg-white border-2 border-black rounded-lg px-2 py-1 text-black font-black text-center text-base shadow-[1px_1px_0px_0px_#000]"
          />
          <Button
            type="button"
            size="sm"
            variant="primary"
            onClick={onSave}
            disabled={isPending}
            className="text-sm"
          >
            Save Score
          </Button>
          {match.status !== "cancelled" && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={onCancelMatch}
              disabled={isPending}
              className="text-sm"
            >
              Cancel Match
            </Button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="text-sm font-bold text-neutral-600 hover:text-black underline ml-auto cursor-pointer"
          >
            Close
          </button>
        </div>
      )}
    </div>
  );
}
