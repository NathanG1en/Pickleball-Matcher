import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";

import type { SessionSnapshotResponse } from "@relly/api-client";
import { calculateWinnerSelection, isPickleScore, isValidScorePair, type MatchScoreEntry } from "@relly/core/rounds/score-entry";
import { isStaleSessionError } from "@relly/core/sessions/stale-session";
import { useAuth } from "@/lib/auth-context";
import { withSavedMatch } from "@/lib/live-session";
import type { MatchScoreDraft, SessionScoreDraftMap } from "@/lib/score-drafts";
import { errorMessage, type SessionWrites } from "./use-session-writes";

const AUTO_SAVE_MS = 1_100;

export type ChangeDrafts = (change: (drafts: SessionScoreDraftMap) => SessionScoreDraftMap) => void;

const withoutDraft = (drafts: SessionScoreDraftMap, matchId: string): SessionScoreDraftMap =>
  Object.fromEntries(Object.entries(drafts).filter(([id]) => id !== matchId));

/**
 * Typing scores for the round in progress. Each change is kept on the phone at once, and a valid
 * pair saves itself after a short pause, when the box loses focus, or when a winner is picked.
 */
export function useScoreEntry({
  groupId,
  sessionId,
  drafts,
  changeDrafts,
  writes,
}: {
  groupId: string;
  sessionId: string;
  drafts: SessionScoreDraftMap;
  changeDrafts: ChangeDrafts;
  writes: SessionWrites;
}) {
  const { api } = useAuth();
  const queryClient = useQueryClient();
  const queryKey = ["session", groupId, sessionId];
  const timers = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  const inFlight = useRef(new Set<string>());
  const [savingIds, setSavingIds] = useState<ReadonlySet<string>>(() => new Set());
  const [fieldErrors, setFieldErrors] = useState<Readonly<Record<string, string>>>({});
  const [pickledMatchId, setPickledMatchId] = useState<string | null>(null);

  useEffect(() => {
    const pending = timers.current;
    return () => Object.values(pending).forEach(clearTimeout);
  }, []);

  const scoresFor = (match: MatchScoreEntry): MatchScoreDraft =>
    drafts[match.id] ?? {
      team1: match.team1Score === null ? "" : String(match.team1Score),
      team2: match.team2Score === null ? "" : String(match.team2Score),
    };

  const save = async (match: MatchScoreEntry, scores: MatchScoreDraft) => {
    clearTimeout(timers.current[match.id]);
    if (match.status === "cancelled" || inFlight.current.has(match.id) || !isValidScorePair(scores)) return;
    const team1Score = Number(scores.team1);
    const team2Score = Number(scores.team2);
    if (match.status === "completed" && team1Score === match.team1Score && team2Score === match.team2Score) return;

    inFlight.current.add(match.id);
    setSavingIds(new Set(inFlight.current));
    setFieldErrors(({ [match.id]: _cleared, ...rest }) => rest);
    try {
      await queryClient.cancelQueries({ queryKey });
      const latest = queryClient
        .getQueryData<SessionSnapshotResponse>(queryKey)
        ?.startedRounds.flatMap((round) => round.matches)
        .find((item) => item.id === match.id);
      const saved = await api.sessions.recordResult(groupId, sessionId, match.id, {
        team1Score,
        team2Score,
        matchVersion: latest?.version ?? match.version,
      });
      queryClient.setQueryData<SessionSnapshotResponse>(queryKey, (current) => withSavedMatch(current, saved.match));
      // Keep anything typed while the save was on its way.
      changeDrafts((current) => {
        const draft = current[match.id];
        return draft && (draft.team1 !== scores.team1 || draft.team2 !== scores.team2) ? current : withoutDraft(current, match.id);
      });
      setPickledMatchId(isPickleScore(team1Score, team2Score) ? match.id : null);
    } catch (failure) {
      const message = errorMessage(failure, "Couldn't save. Your score is kept on this phone.");
      if (isStaleSessionError(message)) await writes.report(failure, message);
      else setFieldErrors((current) => ({ ...current, [match.id]: message }));
    } finally {
      inFlight.current.delete(match.id);
      setSavingIds(new Set(inFlight.current));
    }
  };

  const setScores = (match: MatchScoreEntry, scores: MatchScoreDraft) =>
    changeDrafts((current) => ({ ...current, [match.id]: scores }));

  return {
    scoresFor,
    savingIds,
    fieldErrors,
    pickledMatchId,
    type: (match: MatchScoreEntry, team: "team1" | "team2", text: string) => {
      const scores = { ...scoresFor(match), [team]: text.replace(/[^0-9]/g, "").slice(0, 2) };
      setScores(match, scores);
      clearTimeout(timers.current[match.id]);
      if (isValidScorePair(scores)) timers.current[match.id] = setTimeout(() => void save(match, scores), AUTO_SAVE_MS);
    },
    finishTyping: (match: MatchScoreEntry) => void save(match, scoresFor(match)),
    pickWinner: (match: MatchScoreEntry, team: 1 | 2) => {
      const scores = calculateWinnerSelection(team, scoresFor(match));
      setScores(match, scores);
      void save(match, scores);
    },
    /** Stops automatic saves before the whole round is sent. */
    cancelAutoSave: () => Object.values(timers.current).forEach(clearTimeout),
  };
}

export type ScoreEntry = ReturnType<typeof useScoreEntry>;
