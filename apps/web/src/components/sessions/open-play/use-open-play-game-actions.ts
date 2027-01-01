"use client";

import { useEffect, useState, type Dispatch, type FormEvent, type SetStateAction } from "react";
import { isPickleScore } from "@/components/results/pickle-celebration";
import {
  deleteOpenPlayGameAction,
  endOpenPlaySessionAction,
  submitOpenPlayGameAction,
  updateOpenPlayGameAction,
} from "@/app/actions/open-play";
import { createIdempotencyKey } from "@/lib/utils/idempotency";
import { markSessionEnded } from "@/lib/animations/session-signoff";
import { checkGameEntry, findDuplicateGame, optimisticGame, unratedMatchPlayers } from "@/lib/open-play/game-entry";
import type { OpenPlayGame } from "@/lib/open-play/open-play-games";
import type { SessionGame, SessionRecord } from "@/lib/domain/types";
import type { useOpenPlayGameForm } from "./use-open-play-game-form";
import type { useOpenPlayGameEdit } from "./use-open-play-game-edit";

export interface PendingDuplicateSubmission {
  readonly team1Ids: string[];
  readonly team2Ids: string[];
  readonly team1Score: number;
  readonly team2Score: number;
  readonly existingGameNumber: number;
  readonly existingMatchId: string;
}

export type PendingOpenPlayConfirm = { kind: "end" } | { kind: "delete"; matchId: string };

/**
 * Recording, editing and deleting open play games, and ending the session (#291). New games
 * and deletions show at once and roll back if the server refuses them.
 */
export function useOpenPlayGameActions({
  groupId,
  sessionId,
  isSessionActive,
  isViewerCheckedIn,
  presentPlayerIds,
  allMatches,
  gameForm,
  gameEdit,
  setLocalGames,
  setDeletedMatchIds,
  setCurrentSession,
  closeReviseSession,
  setError,
  showToast,
  triggerSync,
}: {
  groupId: string;
  sessionId: string;
  isSessionActive: boolean;
  isViewerCheckedIn: boolean;
  presentPlayerIds: ReadonlySet<string>;
  allMatches: readonly OpenPlayGame[];
  gameForm: ReturnType<typeof useOpenPlayGameForm>;
  gameEdit: ReturnType<typeof useOpenPlayGameEdit>;
  setLocalGames: Dispatch<SetStateAction<readonly SessionGame[]>>;
  setDeletedMatchIds: Dispatch<SetStateAction<Set<string>>>;
  setCurrentSession: Dispatch<SetStateAction<SessionRecord>>;
  closeReviseSession: () => void;
  setError: (message: string | null) => void;
  showToast: (message: string) => void;
  triggerSync: () => void;
}) {
  const [pendingDuplicate, setPendingDuplicate] = useState<PendingDuplicateSubmission | null>(null);
  const [pickledGameId, setPickledGameId] = useState<string | null>(null);
  const [isSubmittingGame, setIsSubmittingGame] = useState(false);
  const [isEnding, setIsEnding] = useState(false);
  // Styled confirmation for ending the session or deleting a game (no native confirm()).
  const [pendingConfirm, setPendingConfirm] = useState<PendingOpenPlayConfirm | null>(null);
  const [justEndedSession, setJustEndedSession] = useState(false);
  // End sits at the bottom of the page; once the session ends, bring the organizer back up
  // to the completed summary so the sign-off plays in view. Instant, so the animation isn't missed.
  useEffect(() => {
    if (justEndedSession) window.scrollTo({ top: 0, behavior: "auto" });
  }, [justEndedSession]);

  const { matchType, t1p1, t1p2, t2p1, t2p2, hasT1P2, hasT2P2, t1Score, t2Score, setT1Score, setT2Score } = gameForm;

  const executeGameSubmission = async (team1Ids: string[], team2Ids: string[], s1: number, s2: number) => {
    // Optimistic match generation for instant feedback
    const optimisticMatchId = createIdempotencyKey("opt");
    const optimisticMatch = optimisticGame(optimisticMatchId, sessionId, team1Ids, team2Ids, s1, s2, new Date());
    const optimisticMatchPlayers = unratedMatchPlayers(optimisticMatchId, team1Ids, team2Ids);

    setLocalGames((prev) => [
      ...prev.filter((g) => g.game.id !== optimisticMatchId),
      { game: optimisticMatch, matchPlayers: optimisticMatchPlayers },
    ]);

    setT1Score("");
    setT2Score("");
    setIsSubmittingGame(true);
    const rollbackOptimisticGame = (message: string) => {
      setLocalGames((prev) => prev.filter((g) => g.game.id !== optimisticMatchId));
      setPickledGameId(null);
      setT1Score(String(s1));
      setT2Score(String(s2));
      setError(message);
    };
    try {
      const res = await submitOpenPlayGameAction({
        groupId,
        sessionId,
        team1PlayerIds: team1Ids,
        team2PlayerIds: team2Ids,
        team1Score: s1,
        team2Score: s2,
      });

      if (res.ok) {
        const newMatch = res.data;
        gameForm.rememberSubmitted({ matchType, team1PlayerIds: team1Ids, team2PlayerIds: team2Ids });
        setLocalGames((prev) =>
          prev.map((g) =>
            g.game.id === optimisticMatchId
              ? { game: newMatch, matchPlayers: g.matchPlayers.map((mp) => ({ ...mp, matchId: newMatch.id })) }
              : g,
          ),
        );
        showToast("Game submitted successfully!");
        triggerSync();
        if (!isSessionActive) closeReviseSession();
        setPickledGameId(isPickleScore(newMatch.team1Score, newMatch.team2Score) ? newMatch.id : null);
      } else {
        rollbackOptimisticGame(res.error ?? "Failed to submit game.");
      }
    } catch {
      rollbackOptimisticGame("An unexpected error occurred while submitting game.");
    } finally {
      setIsSubmittingGame(false);
    }
  };

  const submitGame = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!isViewerCheckedIn) {
      setError("You must be checked in to this session to record games.");
      return;
    }

    const team1Ids = hasT1P2 ? [t1p1, t1p2] : [t1p1];
    const team2Ids = hasT2P2 ? [t2p1, t2p2] : [t2p1];
    const check = checkGameEntry(team1Ids, team2Ids, t1Score, t2Score, (id) => presentPlayerIds.has(id));
    if (!check.ok) {
      setError(check.error);
      return;
    }
    const { team1Score: s1, team2Score: s2 } = check;

    const duplicate = findDuplicateGame(
      { team1PlayerIds: team1Ids, team2PlayerIds: team2Ids, team1Score: s1, team2Score: s2 },
      allMatches,
    );
    if (duplicate) {
      setPendingDuplicate({
        team1Ids,
        team2Ids,
        team1Score: s1,
        team2Score: s2,
        existingGameNumber: duplicate.gameNumber,
        existingMatchId: duplicate.game.id,
      });
      return;
    }

    await executeGameSubmission(team1Ids, team2Ids, s1, s2);
  };

  const cancelDuplicate = () => {
    setPendingDuplicate(null);
    setT1Score("");
    setT2Score("");
    showToast("Submission cancelled — game was already recorded.");
  };

  const confirmDuplicate = async () => {
    if (!pendingDuplicate) return;
    const { team1Ids, team2Ids, team1Score, team2Score } = pendingDuplicate;
    setPendingDuplicate(null);
    await executeGameSubmission(team1Ids, team2Ids, team1Score, team2Score);
  };

  const startEdit = (match: OpenPlayGame) => {
    gameEdit.startEdit(match);
    setError(null);
  };

  const cancelEdit = () => {
    gameEdit.stopEdit();
    setError(null);
  };

  const saveEdit = async (e: FormEvent) => {
    e.preventDefault();
    const { editingMatchId } = gameEdit;
    if (!editingMatchId) return;
    setError(null);

    const team1Ids = gameEdit.editHasT1P2 ? [gameEdit.editT1p1, gameEdit.editT1p2] : [gameEdit.editT1p1];
    const team2Ids = gameEdit.editHasT2P2 ? [gameEdit.editT2p1, gameEdit.editT2p2] : [gameEdit.editT2p1];
    const editingMatch = allMatches.find((m) => m.id === editingMatchId);
    // A player already in the game may stay in it after leaving the session.
    const existingMatchPids = new Set(
      editingMatch ? [...editingMatch.team1PlayerIds, ...editingMatch.team2PlayerIds] : [],
    );
    const check = checkGameEntry(
      team1Ids,
      team2Ids,
      gameEdit.editT1Score,
      gameEdit.editT2Score,
      (id) => presentPlayerIds.has(id) || existingMatchPids.has(id),
    );
    if (!check.ok) {
      setError(check.error);
      return;
    }
    const { team1Score: s1, team2Score: s2 } = check;

    gameEdit.setIsSavingEdit(true);
    try {
      const res = await updateOpenPlayGameAction({
        groupId,
        sessionId,
        matchId: editingMatchId,
        team1PlayerIds: team1Ids,
        team2PlayerIds: team2Ids,
        team1Score: s1,
        team2Score: s2,
      });

      if (res.ok) {
        const updatedMatchPlayers = unratedMatchPlayers(editingMatchId, team1Ids, team2Ids);
        setLocalGames((prev) =>
          prev.map((g) =>
            g.game.id === editingMatchId
              ? {
                  game: { ...g.game, team1Score: s1, team2Score: s2, rated: team1Ids.length === 2 && team2Ids.length === 2 },
                  matchPlayers: updatedMatchPlayers,
                }
              : g,
          ),
        );
        if (pickledGameId === editingMatchId) setPickledGameId(null);
        gameEdit.stopEdit();
        showToast("Game updated successfully!");
        triggerSync();
      } else {
        setError(res.error ?? "Failed to update game.");
      }
    } catch {
      setError("An unexpected error occurred while updating the game.");
    } finally {
      gameEdit.setIsSavingEdit(false);
    }
  };

  const restoreDeleted = (matchId: string) =>
    setDeletedMatchIds((prev) => {
      const next = new Set(prev);
      next.delete(matchId);
      return next;
    });

  const performDeleteMatch = async (matchId: string) => {
    setDeletedMatchIds((prev) => new Set([...prev, matchId]));
    try {
      const res = await deleteOpenPlayGameAction({ groupId, sessionId, matchId });
      if (res.ok) {
        if (pickledGameId === matchId) setPickledGameId(null);
        showToast("Game deleted.");
        triggerSync();
      } else {
        restoreDeleted(matchId);
        setError(res.error ?? "Failed to delete game.");
      }
    } catch {
      restoreDeleted(matchId);
      setError("An unexpected error occurred while deleting game.");
    }
  };

  const performEndSession = async () => {
    setIsEnding(true);
    setError(null);
    try {
      const res = await endOpenPlaySessionAction({ groupId, sessionId });
      if (res.ok) {
        markSessionEnded(groupId, sessionId);
        setCurrentSession((prev) => ({ ...prev, status: "completed", endedAt: new Date() }));
        setPickledGameId(null);
        setJustEndedSession(true);
      } else {
        setError(res.error ?? "Failed to end session.");
      }
    } catch {
      setError("An unexpected error occurred while ending session.");
    } finally {
      setIsEnding(false);
    }
  };

  const celebratePickleId =
    pickledGameId && allMatches.some((match) => match.id === pickledGameId && isPickleScore(match.team1Score, match.team2Score))
      ? pickledGameId
      : null;

  return {
    isSubmittingGame,
    isEnding,
    celebratePickleId,
    submitGame,
    pendingDuplicate,
    cancelDuplicate,
    confirmDuplicate,
    startEdit,
    cancelEdit,
    saveEdit,
    pendingConfirm,
    requestDelete: (matchId: string) => setPendingConfirm({ kind: "delete", matchId }),
    requestEnd: () => {
      if (isEnding) return;
      setPendingConfirm({ kind: "end" });
    },
    cancelConfirm: () => setPendingConfirm(null),
    confirm: () => {
      const action = pendingConfirm;
      setPendingConfirm(null);
      if (action?.kind === "end") void performEndSession();
      else if (action?.kind === "delete") void performDeleteMatch(action.matchId);
    },
  };
}

export type OpenPlayGameActions = ReturnType<typeof useOpenPlayGameActions>;
