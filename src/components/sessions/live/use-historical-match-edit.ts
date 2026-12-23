"use client";

import { useState, type Dispatch } from "react";
import { cancelMatchAction, recordResultAction } from "@/app/actions/results";
import { createIdempotencyKey } from "@/lib/utils/idempotency";
import type { LiveSessionEvent } from "@/lib/rounds/live-session-reducer";
import type { StartedRoundRecord } from "@/lib/domain/types";

type RoundMatch = StartedRoundRecord["matches"][number];

/** Correcting or cancelling a game in a past round, one game at a time (#291). */
export function useHistoricalMatchEdit({
  groupId,
  sessionId,
  dispatch,
  setError,
  setIsPending,
}: {
  groupId: string;
  sessionId: string;
  dispatch: Dispatch<LiveSessionEvent>;
  setError: (message: string | null) => void;
  setIsPending: (pending: boolean) => void;
}) {
  const [editingMatchId, setEditingMatchId] = useState<string | null>(null);
  const [scores, setScores] = useState<{ team1: string; team2: string }>({ team1: "", team2: "" });

  const save = async (matchId: string, matchVersion: number) => {
    const t1 = parseInt(scores.team1, 10);
    const t2 = parseInt(scores.team2, 10);
    if (isNaN(t1) || isNaN(t2)) return;

    setIsPending(true);
    setError(null);
    try {
      const res = await recordResultAction({
        groupId,
        sessionId,
        matchId,
        team1Score: t1,
        team2Score: t2,
        matchVersion,
        idempotencyKey: createIdempotencyKey(`hist_${matchId}`),
      });
      if (res.ok) {
        dispatch({
          type: "scoresRecorded",
          scores: [{ matchId, team1Score: t1, team2Score: t2, completedAt: res.data?.completedAt }],
          now: new Date(),
          clearDrafts: false,
        });
        setEditingMatchId(null);
      } else {
        setError(res.error);
      }
    } catch {
      setError("Failed to update historical score.");
    } finally {
      setIsPending(false);
    }
  };

  const cancelMatch = async (matchId: string, matchVersion: number) => {
    setIsPending(true);
    setError(null);
    try {
      const res = await cancelMatchAction({
        groupId,
        sessionId,
        matchId,
        matchVersion,
        idempotencyKey: createIdempotencyKey(`hist_cancel_${matchId}`),
      });
      if (res.ok) {
        dispatch({ type: "matchCancelled", matchId, clearDraft: false });
        setEditingMatchId(null);
      } else {
        setError(res.error);
      }
    } catch {
      setError("Failed to cancel historical match.");
    } finally {
      setIsPending(false);
    }
  };

  return {
    editingMatchId,
    scores,
    setScores,
    startEdit: (match: RoundMatch) => {
      setEditingMatchId(match.id);
      setScores({
        team1: match.team1Score !== null ? String(match.team1Score) : "",
        team2: match.team2Score !== null ? String(match.team2Score) : "",
      });
    },
    stopEdit: () => setEditingMatchId(null),
    save,
    cancelMatch,
  };
}
