"use client";

import { useEffect, useState, type Dispatch, type SetStateAction, type TransitionStartFunction } from "react";
import {
  completeRoundAction,
  endSessionAction,
  proposeRoundAction,
  reshuffleRoundAction,
  saveAndStartNextRoundAction,
  startRoundAction,
  undoLatestRoundAction,
  updateStayTogetherPairsAction,
} from "@/app/actions/sessions";
import { cancelMatchAction, recordMultipleResultsAction, recordResultAction } from "@/app/actions/results";
import { isPickleScore } from "@/components/results/pickle-celebration";
import { candidateKey } from "@/lib/matchmaking/generate-round";
import type { StayTogetherPair } from "@/lib/matchmaking/types";
import { markSessionEnded } from "@/lib/animations/session-signoff";
import { isStaleSessionError } from "@/lib/sessions/stale-session";
import { clearLineupDraft, lineupDraftKey } from "@/lib/rounds/lineup-draft";
import { clearLineupChoice, defaultLineupSeed, saveLineupChoice } from "@/lib/rounds/lineup-seed";
import { keptLineupFromRound, proposalFromKeptLineup } from "@/lib/rounds/kept-lineup";
import { readyScores, type LiveScoreRow } from "@/lib/sessions/live-session-view";
import { createIdempotencyKey } from "@/lib/utils/idempotency";
import type { LiveSessionEvent } from "@/lib/rounds/live-session-reducer";
import type {
  AttendanceRecord,
  MatchPlayerRecord,
  MatchRecord,
  PlayerRecord,
  RoundProposal,
  SessionRecord,
  StartedRoundRecord,
} from "@/lib/domain/types";

export type PendingRoundConfirm = "end" | "reshuffle" | "undo" | "editLineup";

type Drafts = Readonly<Record<string, { team1: string; team2: string }>>;

/**
 * Everything an organizer does to the rounds of a live session (#291): propose, reshuffle,
 * start, score, cancel, advance, edit the lineup, undo, and end. Changes show at once and roll
 * back if the server refuses them. Irreversible ones wait for `confirm`.
 */
export function useRoundActions({
  groupId,
  canManage,
  currentSession,
  rounds,
  latestStarted,
  isRoundInProgress,
  currentAttendance,
  sessionPlayers,
  scoreRows,
  scoreDrafts,
  hasUnsavedScores,
  latestRoundSavedScores,
  latestRoundPickupGames,
  confirmMatchups,
  lineup,
  isPending,
  dispatch,
  setError,
  reportStaleLineup,
  setFieldErrors,
  setIsPending,
  startGeneratingRound,
  setSavingMatchIds,
  clearPendingReturnToSetup,
}: {
  groupId: string;
  canManage: boolean;
  currentSession: SessionRecord;
  rounds: readonly StartedRoundRecord[];
  latestStarted: StartedRoundRecord | undefined;
  isRoundInProgress: boolean;
  currentAttendance: readonly AttendanceRecord[];
  sessionPlayers: readonly PlayerRecord[];
  scoreRows: readonly LiveScoreRow[];
  scoreDrafts: Drafts;
  hasUnsavedScores: boolean;
  latestRoundSavedScores: number;
  latestRoundPickupGames: number;
  confirmMatchups: boolean;
  lineup: {
    proposalRoundNumber: number;
    activeProposal: RoundProposal | null;
    preGeneratedProposal: RoundProposal | null;
    matchmakingVariety: number;
    setMatchmakingVariety: (variety: number) => void;
  };
  isPending: boolean;
  dispatch: Dispatch<LiveSessionEvent>;
  setError: (message: string | null) => void;
  /** Shows a stale-lineup start error and holds the start buttons until fresh attendance lands. */
  reportStaleLineup: (message: string) => void;
  setFieldErrors: Dispatch<SetStateAction<Record<string, string>>>;
  setIsPending: (pending: boolean) => void;
  startGeneratingRound: TransitionStartFunction;
  setSavingMatchIds: Dispatch<SetStateAction<Set<string>>>;
  clearPendingReturnToSetup: () => void;
}) {
  const { activeProposal, preGeneratedProposal, matchmakingVariety, proposalRoundNumber } = lineup;
  const [pickledMatchId, setPickledMatchId] = useState<string | null>(null);
  // One styled confirmation for the live screen's irreversible actions (no native confirm()).
  const [pendingConfirm, setPendingConfirm] = useState<PendingRoundConfirm | null>(null);
  const [justEndedSession, setJustEndedSession] = useState(false);
  // End sits at the bottom of the page; once the session ends, bring the organizer back up
  // to the completed summary so the sign-off plays in view. Instant, so the animation isn't missed.
  useEffect(() => {
    if (justEndedSession) window.scrollTo({ top: 0, behavior: "auto" });
  }, [justEndedSession]);

  const unmarkSaving = (matchIds: Iterable<string>) =>
    setSavingMatchIds((prev) => {
      const next = new Set(prev);
      for (const id of matchIds) next.delete(id);
      return next;
    });

  const revertLatestRoundState = (proposal: RoundProposal | null, roundId: string, clearDrafts: boolean) => {
    const nextRound = Math.max(0, currentSession.currentRoundNumber - 1) + 1;
    dispatch({ type: "roundRemoved", roundId, proposal, nextRound, clearDrafts });
    clearPendingReturnToSetup();
  };

  // A lineup can go stale when a player leaves from their phone or another organizer
  // changes attendance. The server names who changed; refreshing pulls in the current
  // attendance so the next tap uses an up-to-date lineup.
  const reportStartError = (message: string) => {
    if (!/out of date/i.test(message)) {
      setError(message);
      return;
    }
    reportStaleLineup(message);
  };

  const restoreAdvanceSnapshot = (
    previousRounds: readonly StartedRoundRecord[],
    previousSession: SessionRecord,
    previousDrafts: Drafts,
    errorMessage: string,
    useReportStartError = false,
  ) => {
    dispatch({ type: "restored", rounds: previousRounds, session: previousSession, drafts: previousDrafts });
    if (useReportStartError) {
      reportStartError(errorMessage);
    } else {
      setError(errorMessage);
    }
  };

  const regenerate = (variety = matchmakingVariety) => {
    if (isPending) return;
    setError(null);
    startGeneratingRound(async () => {
      try {
        let nextSeed = Math.floor(Math.random() * 0xffff_ffff);
        if (activeProposal && nextSeed === activeProposal.seed) {
          nextSeed = (nextSeed + 1) % 0xffff_ffff;
        }
        let res = await proposeRoundAction({
          groupId,
          sessionId: currentSession.id,
          sessionVersion: currentSession.version,
          seed: nextSeed,
          temperature: variety,
        });
        if (res.ok) {
          const currentKey = activeProposal ? candidateKey(activeProposal) : "";
          if (currentKey && candidateKey(res.data) === currentKey) {
            for (let attempt = 0; attempt < 3; attempt++) {
              const retrySeed = Math.floor(Math.random() * 0xffff_ffff);
              const retryRes = await proposeRoundAction({
                groupId,
                sessionId: currentSession.id,
                sessionVersion: currentSession.version,
                seed: retrySeed,
                temperature: variety,
              });
              if (retryRes.ok && candidateKey(retryRes.data) !== currentKey) {
                res = retryRes;
                break;
              }
            }
          }

          if (currentKey && candidateKey(res.data) === currentKey) {
            setError("No alternative lineup was found. The current lineup remains the fairest available matchup.");
            return;
          }

          clearLineupDraft(lineupDraftKey(currentSession.id));
          saveLineupChoice(currentSession.id, {
            roundNumber: proposalRoundNumber,
            sessionVersion: currentSession.version,
            seed: res.data.seed,
            temperature: variety,
          });
          dispatch({ type: "proposalReplaced", proposal: res.data });
        } else {
          setError(res.error);
        }
      } catch {
        setError("Failed to reshuffle matchups.");
      }
    });
  };

  const applyPartnerSession = async (updated: SessionRecord) => {
    dispatch({ type: "sessionReplaced", session: updated });
    clearLineupDraft(lineupDraftKey(updated.id));
    clearLineupChoice(updated.id);
    dispatch({ type: "proposalReplaced", proposal: null });
    if (canManage && updated.status === "active" && !isRoundInProgress) {
      const generated = await proposeRoundAction({
        groupId,
        sessionId: updated.id,
        sessionVersion: updated.version,
        seed: defaultLineupSeed(updated.id, proposalRoundNumber),
        temperature: matchmakingVariety,
      });
      if (generated.ok) dispatch({ type: "proposalReplaced", proposal: generated.data });
      else setError(generated.error);
    }
  };

  const savePairs = async (pairs: readonly StayTogetherPair[]) => {
    if (isPending) return;
    setIsPending(true);
    setError(null);
    try {
      const saved = await updateStayTogetherPairsAction({ groupId, sessionId: currentSession.id, sessionVersion: currentSession.version, pairs });
      if (!saved.ok) { setError(saved.error); return; }
      await applyPartnerSession(saved.data);
    } catch {
      setError("Unable to save Stay Together pairs. Please try again.");
    } finally {
      setIsPending(false);
    }
  };

  const pickupGameAdded = (match: MatchRecord, matchPlayers: readonly MatchPlayerRecord[]) => {
    const hadNoRound = !rounds.some((sr) => sr.round.id === match.roundId);
    dispatch({ type: "pickupMatchAdded", match, matchPlayers, sessionId: currentSession.id, now: new Date() });
    if (hadNoRound && canManage) {
      regenerate();
    }
  };

  const performReshuffleInProgressRound = () => {
    if (!latestStarted || isPending) return;
    setError(null);
    startGeneratingRound(async () => {
      try {
        const res = await reshuffleRoundAction({
          groupId,
          sessionId: currentSession.id,
          sessionVersion: currentSession.version,
          roundId: latestStarted.round.id,
          roundVersion: latestStarted.round.version,
          idempotencyKey: createIdempotencyKey("reshuffle"),
          temperature: matchmakingVariety,
        });
        if (res.ok) {
          clearLineupDraft(lineupDraftKey(currentSession.id));
          saveLineupChoice(currentSession.id, {
            roundNumber: latestStarted.round.roundNumber,
            sessionVersion: currentSession.version + 1,
            seed: res.data.seed,
            temperature: matchmakingVariety,
          });
          startGeneratingRound(() => {
            revertLatestRoundState(res.data, latestStarted.round.id, true);
            // The revalidating action already returns the fresh server tree.
          });
        } else {
          setError(res.error);
        }
      } catch {
        setError("Failed to reshuffle matchups.");
      }
    });
  };

  const startRound = (customProposal?: {
    courts: readonly { courtNumber: number; team1: readonly string[]; team2: readonly string[] }[];
    sitting: readonly string[];
  }) => {
    if (!activeProposal || isPending) return;
    setError(null);
    const proposalToUse = customProposal ?? activeProposal;
    startGeneratingRound(async () => {
      try {
        const res = await startRoundAction({
          groupId,
          sessionId: currentSession.id,
          sessionVersion: currentSession.version,
          seed: activeProposal.seed,
          idempotencyKey: createIdempotencyKey("start_rd"),
          manualCourts: proposalToUse.courts.map((c) => ({
            courtNumber: c.courtNumber,
            team1: [...c.team1],
            team2: [...c.team2],
          })),
          manualSitting: [...proposalToUse.sitting],
        });
        if (res.ok) {
          clearLineupDraft(lineupDraftKey(currentSession.id));
          clearLineupChoice(currentSession.id);
          startGeneratingRound(() => {
            dispatch({ type: "roundStarted", roundNumber: res.data.roundNumber });
            // The revalidating action already returns the fresh server tree.
          });
        } else {
          reportStartError(res.error);
        }
      } catch {
        setError("Failed to start round.");
      }
    });
  };

  const saveAllScores = async () => {
    if (!latestStarted) return;
    const entriesToSave = readyScores(scoreRows, scoreDrafts);
    if (entriesToSave.length === 0) return;

    const matchIds = new Set(entriesToSave.map((e) => e.matchId));
    setSavingMatchIds((prev) => new Set([...prev, ...matchIds]));
    setError(null);

    try {
      const res = await recordMultipleResultsAction({
        groupId,
        sessionId: currentSession.id,
        results: entriesToSave.map((e) => ({
          matchId: e.matchId,
          team1Score: e.team1Score,
          team2Score: e.team2Score,
          matchVersion: e.version,
        })),
        idempotencyKey: createIdempotencyKey("save_all"),
      });
      if (res.ok) {
        dispatch({ type: "scoresRecorded", scores: entriesToSave, now: new Date(), clearDrafts: true });
        const pickle = entriesToSave.find((e) => isPickleScore(e.team1Score, e.team2Score));
        setPickledMatchId(pickle ? pickle.matchId : null);
      } else {
        setError(res.error);
      }
    } catch {
      setError("Failed to save match results.");
    } finally {
      unmarkSaving(entriesToSave.map((e) => e.matchId));
    }
  };

  const saveAndStartNextRound = async () => {
    if (!latestStarted || isPending) return;
    const entriesToSave = readyScores(scoreRows, scoreDrafts);
    setError(null);
    const proposalToUse = preGeneratedProposal;
    const previousRounds = rounds;
    const previousSession = currentSession;
    const previousDrafts = scoreDrafts;

    if (confirmMatchups) {
      // Optimistically advance to the proposed round screen (CurrentRoundView for matchup review and manual edit)
      dispatch({ type: "advancedForReview", latest: latestStarted, scores: entriesToSave, proposal: proposalToUse ?? null });

      startGeneratingRound(async () => {
        try {
          if (entriesToSave.length > 0) {
            await recordMultipleResultsAction({
              groupId,
              sessionId: currentSession.id,
              results: entriesToSave.map((e) => ({
                matchId: e.matchId,
                team1Score: e.team1Score,
                team2Score: e.team2Score,
                matchVersion: e.version,
              })),
              idempotencyKey: createIdempotencyKey("save_results"),
            });
          }
          const res = await completeRoundAction({
            groupId,
            sessionId: currentSession.id,
            sessionVersion: currentSession.version,
            roundId: latestStarted.round.id,
            roundVersion: latestStarted.round.version,
            idempotencyKey: createIdempotencyKey("complete_rd"),
          });
          if (res.ok) {
            if (!proposalToUse) {
              const generated = await proposeRoundAction({
                groupId,
                sessionId: currentSession.id,
                sessionVersion: currentSession.version,
                seed: defaultLineupSeed(currentSession.id, latestStarted.round.roundNumber + 1),
                temperature: matchmakingVariety,
              });
              if (generated.ok) {
                dispatch({ type: "proposalReplaced", proposal: generated.data });
              }
            }
          } else {
            restoreAdvanceSnapshot(previousRounds, previousSession, previousDrafts, res.error, true);
          }
        } catch {
          restoreAdvanceSnapshot(previousRounds, previousSession, previousDrafts, "Failed to advance to next round.");
        }
      });
      return;
    }

    // Optimistically advance UI immediately on click
    if (proposalToUse) {
      dispatch({
        type: "advancedOptimistically",
        latest: latestStarted,
        scores: entriesToSave,
        proposal: proposalToUse,
        sessionId: currentSession.id,
      });
    }

    startGeneratingRound(async () => {
      try {
        const res = await saveAndStartNextRoundAction({
          groupId,
          sessionId: currentSession.id,
          sessionVersion: currentSession.version,
          roundId: latestStarted.round.id,
          roundVersion: latestStarted.round.version,
          results: entriesToSave.map((e) => ({
            matchId: e.matchId,
            team1Score: e.team1Score,
            team2Score: e.team2Score,
            matchVersion: e.version,
          })),
          idempotencyKey: createIdempotencyKey("save_and_start"),
          manualCourts: proposalToUse?.courts.map((c) => ({
            courtNumber: c.courtNumber,
            team1: [...c.team1],
            team2: [...c.team2],
          })),
          manualSitting: proposalToUse?.sitting ? [...proposalToUse.sitting] : undefined,
          seed: proposalToUse?.seed,
        });

        if (res.ok) {
          clearLineupDraft(lineupDraftKey(currentSession.id));
          dispatch({
            type: "advancedOnServer",
            latest: latestStarted,
            completedRound: res.data.completedRound,
            startedRound: res.data.startedRound,
            scores: entriesToSave,
          });
        } else {
          dispatch({ type: "restored", rounds: previousRounds, session: previousSession, drafts: previousDrafts });
          reportStartError(res.error);
        }
      } catch {
        dispatch({ type: "restored", rounds: previousRounds, session: previousSession, drafts: previousDrafts });
        setError("Failed to advance to next round.");
      }
    });
  };

  const saveResult = async (matchId: string, team1Score: number, team2Score: number) => {
    if (!latestStarted) return;
    const match = latestStarted.matches.find((m) => m.id === matchId);
    if (!match) return;

    setSavingMatchIds((prev) => new Set([...prev, matchId]));
    setError(null);
    setFieldErrors((prev) => {
      const next = { ...prev };
      delete next[matchId];
      return next;
    });

    try {
      const res = await recordResultAction({
        groupId,
        sessionId: currentSession.id,
        matchId,
        team1Score,
        team2Score,
        matchVersion: match.version,
        idempotencyKey: createIdempotencyKey(`res_${matchId}`),
      });
      if (res.ok) {
        dispatch({
          type: "scoresRecorded",
          scores: [{ matchId, team1Score, team2Score, completedAt: res.data?.completedAt }],
          now: new Date(),
          clearDrafts: true,
        });
        setPickledMatchId(isPickleScore(team1Score, team2Score) ? matchId : null);
      } else if (isStaleSessionError(res.error)) {
        setError(res.error);
      } else {
        setFieldErrors((prev) => ({ ...prev, [matchId]: res.error }));
      }
    } catch {
      setFieldErrors((prev) => ({ ...prev, [matchId]: "Failed to save match result." }));
    } finally {
      unmarkSaving([matchId]);
    }
  };

  const cancelMatch = async (matchId: string) => {
    let matchToCancel: MatchRecord | undefined;
    for (const sr of rounds) {
      const found = sr.matches.find((m) => m.id === matchId);
      if (found) {
        matchToCancel = found;
        break;
      }
    }
    if (!matchToCancel) return;

    // Optimistically mark as cancelled immediately
    const previousRounds = rounds;
    dispatch({ type: "matchCancelled", matchId, clearDraft: true });

    setSavingMatchIds((prev) => new Set([...prev, matchId]));
    try {
      const res = await cancelMatchAction({
        groupId,
        sessionId: currentSession.id,
        matchId,
        matchVersion: matchToCancel.version,
        idempotencyKey: createIdempotencyKey(`cancel_${matchId}`),
      });
      if (!res.ok) {
        dispatch({ type: "restored", rounds: previousRounds });
        setError(res.error);
      }
    } catch {
      dispatch({ type: "restored", rounds: previousRounds });
      setError("Failed to cancel match.");
    } finally {
      unmarkSaving([matchId]);
    }
  };

  const nextRound = () => {
    if (!latestStarted || hasUnsavedScores || isPending) return;
    setError(null);
    const proposalToUse = preGeneratedProposal;
    const previousRounds = rounds;
    dispatch({
      type: "roundCompleted",
      roundId: latestStarted.round.id,
      completedAt: latestStarted.round.startedAt,
      proposal: proposalToUse ?? null,
    });
    startGeneratingRound(async () => {
      try {
        const res = await completeRoundAction({
          groupId,
          sessionId: currentSession.id,
          sessionVersion: currentSession.version,
          roundId: latestStarted.round.id,
          roundVersion: latestStarted.round.version,
          idempotencyKey: createIdempotencyKey("next_rd"),
        });
        if (res.ok) {
          if (!proposalToUse) {
            dispatch({ type: "proposalReplaced", proposal: null });
          }
        } else {
          dispatch({ type: "restored", rounds: previousRounds });
          setError(res.error);
        }
      } catch {
        dispatch({ type: "restored", rounds: previousRounds });
        setError("Failed to advance to next round.");
      }
    });
  };

  // Sends the round in progress back to setup with its lineup unchanged, so the
  // organizer can move a player with Manual Edit and start it again.
  const performEditLineup = () => {
    if (!latestStarted || isPending) return;
    setError(null);
    const presentIds = currentAttendance
      .filter((a) => a.leftRound === null && sessionPlayers.some((p) => p.id === a.playerId && p.active))
      .map((a) => a.playerId);
    const kept = keptLineupFromRound(latestStarted, currentSession.courtCount, presentIds);
    startGeneratingRound(async () => {
      try {
        const res = await undoLatestRoundAction({
          groupId,
          sessionId: currentSession.id,
          sessionVersion: currentSession.version,
          roundId: latestStarted.round.id,
          roundVersion: latestStarted.round.version,
          idempotencyKey: createIdempotencyKey("edit_lineup"),
        });
        if (res.ok) {
          clearLineupDraft(lineupDraftKey(currentSession.id));
          saveLineupChoice(currentSession.id, {
            roundNumber: latestStarted.round.roundNumber,
            sessionVersion: currentSession.version + 1,
            seed: latestStarted.round.seed,
            temperature: matchmakingVariety,
            lineup: kept,
          });
          startGeneratingRound(() => {
            revertLatestRoundState(proposalFromKeptLineup(kept, latestStarted.round.seed), latestStarted.round.id, true);
          });
        } else {
          setError(res.error);
        }
      } catch {
        setError("Failed to edit the lineup.");
      }
    });
  };

  const performUndo = () => {
    if (!latestStarted || isPending) return;
    setError(null);
    startGeneratingRound(async () => {
      try {
        const res = await undoLatestRoundAction({
          groupId,
          sessionId: currentSession.id,
          sessionVersion: currentSession.version,
          roundId: latestStarted.round.id,
          roundVersion: latestStarted.round.version,
          idempotencyKey: createIdempotencyKey("undo"),
        });
        if (res.ok) {
          startGeneratingRound(() => {
            revertLatestRoundState(null, latestStarted.round.id, false);
            // The revalidating action already returns the fresh server tree.
          });
        } else {
          setError(res.error);
        }
      } catch {
        setError("Failed to undo round.");
      }
    });
  };

  const executeEndSession = async () => {
    setIsPending(true);
    setError(null);
    try {
      const res = await endSessionAction({
        groupId,
        sessionId: currentSession.id,
        sessionVersion: currentSession.version,
        idempotencyKey: createIdempotencyKey("end"),
      });
      if (res.ok) {
        markSessionEnded(groupId, currentSession.id);
        dispatch({ type: "sessionEnded", endedAt: new Date() });
        setJustEndedSession(true);
        return;
      } else {
        setError(res.error);
      }
    } catch {
      setError("Failed to end session.");
    } finally {
      setIsPending(false);
    }
  };

  return {
    pickledMatchId,
    regenerate,
    changeVariety: (newVariety: number) => {
      lineup.setMatchmakingVariety(newVariety);
      regenerate(newVariety);
    },
    savePairs,
    applyPartnerSession,
    pickupGameAdded,
    startRound,
    saveAllScores,
    saveAndStartNextRound,
    saveResult,
    cancelMatch,
    nextRound,
    performEditLineup,

    pendingConfirm,
    requestReshuffle: () => {
      if (!latestStarted || isPending) return;
      setPendingConfirm("reshuffle");
    },
    requestEditLineup: () => {
      if (!latestStarted || !isRoundInProgress || isPending) return;
      if (latestRoundSavedScores > 0 || latestRoundPickupGames > 0) setPendingConfirm("editLineup");
      else performEditLineup();
    },
    requestUndo: () => {
      if (!latestStarted || isPending) return;
      setPendingConfirm("undo");
    },
    requestEnd: () => setPendingConfirm("end"),
    cancelConfirm: () => setPendingConfirm(null),
    confirm: () => {
      const action = pendingConfirm;
      setPendingConfirm(null);
      if (action === "end") void executeEndSession();
      else if (action === "reshuffle") performReshuffleInProgressRound();
      else if (action === "undo") performUndo();
      else if (action === "editLineup") performEditLineup();
    },
  };
}
