import { useState } from "react";

import type { LineupInput } from "@relly/api-client";
import type { RoundProposal } from "@relly/core";
import { keptLineupFromRound } from "@relly/core/rounds/kept-lineup";
import type { Lineup } from "@relly/core/rounds/lineup-editing";
import { readyScores, type LiveScoreRow } from "@relly/core/sessions/live-session-view";
import { useAuth } from "@/lib/auth-context";
import { presentPlayerIds, type LiveSnapshot } from "@/lib/live-session";
import type { SessionScoreDraftMap } from "@/lib/score-drafts";
import { submitRound } from "./submit-round";
import type { NextLineup } from "./use-next-lineup";
import type { ChangeDrafts, ScoreEntry } from "./use-score-entry";
import type { SessionWrites } from "./use-session-writes";

export type PendingRoundConfirm = "end" | "reshuffle" | "undo" | "editLineup";

const lineupInput = (proposal: RoundProposal, edited?: Lineup): LineupInput => ({
  courts: (edited?.courts ?? proposal.courts).map(({ courtNumber, team1, team2 }) => ({ courtNumber, team1, team2 })),
  sitting: edited?.sitting ?? proposal.sitting,
  seed: proposal.seed,
});

/** Everything an organizer does to the rounds of a live session. What can't be undone asks first. */
export function useRoundActions({
  snapshot,
  lineup,
  writes,
  scores,
}: {
  snapshot: LiveSnapshot;
  lineup: NextLineup;
  writes: SessionWrites;
  scores: {
    readonly rows: readonly LiveScoreRow[];
    readonly drafts: SessionScoreDraftMap;
    readonly change: ChangeDrafts;
    readonly entry: ScoreEntry;
  };
}) {
  const { api } = useAuth();
  const [pendingConfirm, setPendingConfirm] = useState<PendingRoundConfirm | null>(null);
  const { session, startedRounds, viewer } = snapshot;
  const latest = startedRounds.at(-1);
  const inProgress = latest?.round.status === "started" ? latest : null;
  const { groupId, id: sessionId } = session;
  const savedScores = latest?.matches.filter((match) => match.status === "completed").length ?? 0;
  const pickupGames = latest?.matches.filter((match) => match.courtNumber > session.courtCount).length ?? 0;
  const clearDrafts = () => scores.change(() => ({}));

  const editLineup = () => {
    if (!inProgress) return Promise.resolve(false);
    return writes.run(async () => {
      await api.sessions.undoLatestRound(groupId, sessionId);
      clearDrafts();
      lineup.choose({
        roundNumber: inProgress.round.roundNumber,
        sessionVersion: session.version + 1,
        seed: inProgress.round.seed,
        temperature: lineup.variety,
        lineup: keptLineupFromRound(inProgress, session.courtCount, presentPlayerIds(snapshot)),
      });
    }, "Failed to edit the lineup.");
  };

  const reshuffleInProgress = () => {
    if (!inProgress) return Promise.resolve(false);
    return writes.run(async () => {
      const { proposal } = await api.sessions.reshuffleRound(groupId, sessionId, {
        roundId: inProgress.round.id,
        temperature: lineup.variety,
      });
      clearDrafts();
      lineup.choose({
        roundNumber: inProgress.round.roundNumber,
        sessionVersion: session.version + 1,
        seed: proposal.seed,
        temperature: lineup.variety,
      });
    }, "Failed to reshuffle matchups.");
  };

  const undo = () => writes.run(() => api.sessions.undoLatestRound(groupId, sessionId), "Failed to undo round.");

  const end = () =>
    writes.run(async () => {
      await api.sessions.end(groupId, sessionId);
      clearDrafts();
    }, "Failed to end session.");

  return {
    savedScores,
    pickupGames,
    /** Nothing would be lost by sending the round in progress back to setup. */
    canReturnToSetup: Boolean(
      inProgress && savedScores === 0 && pickupGames === 0 && Object.values(scores.drafts).every((draft) => !draft.team1 && !draft.team2),
    ),
    editLineup,

    reshuffleProposal: (variety?: number) => {
      if (variety !== undefined) lineup.setVariety(variety);
      writes.setError(lineup.reshuffle(variety));
    },

    startRound: (edited?: Lineup) => {
      const { proposal } = lineup;
      if (!proposal) return;
      void writes.run(async () => {
        await api.sessions.startRound(groupId, sessionId, {
          proposal: lineupInput(proposal, edited),
          sessionVersion: session.version,
        });
        lineup.clear();
      }, "Failed to start round.");
    },

    saveAndStartNext: () => {
      if (!inProgress) return;
      scores.entry.cancelAutoSave();
      void writes.run(async () => {
        await submitRound(api, {
          groupId,
          sessionId,
          sessionVersion: session.version,
          roundId: inProgress.round.id,
          roundVersion: inProgress.round.version,
          results: readyScores(scores.rows, scores.drafts).map(({ version, ...score }) => ({ ...score, matchVersion: version })),
          nextLineup: lineup.upcoming ? lineupInput(lineup.upcoming) : null,
          reviewNext: viewer.uiPreferences.confirmMatchups,
        });
        clearDrafts();
      }, "Failed to advance to next round.");
    },

    cancelMatch: (matchId: string) =>
      writes.run(async () => {
        await api.sessions.cancelMatch(groupId, sessionId, matchId);
        scores.change(({ [matchId]: _dropped, ...rest }) => rest);
      }, "Failed to cancel match."),

    pendingConfirm,
    ask: setPendingConfirm,
    askEditLineup: () => {
      if (savedScores > 0 || pickupGames > 0) setPendingConfirm("editLineup");
      else void editLineup();
    },
    cancelConfirm: () => setPendingConfirm(null),
    confirm: () => {
      const action = pendingConfirm;
      setPendingConfirm(null);
      if (action === "end") void end();
      else if (action === "reshuffle") void reshuffleInProgress();
      else if (action === "undo") void undo();
      else if (action === "editLineup") void editLineup();
    },
  };
}

export type RoundActions = ReturnType<typeof useRoundActions>;
