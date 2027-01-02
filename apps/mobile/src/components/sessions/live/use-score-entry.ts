import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";

import type { SessionSnapshotResponse } from "@relly/api-client";
import { calculateWinnerSelection, isPickleScore, isValidScorePair, type MatchScoreEntry } from "@relly/core/rounds/score-entry";
import { isStaleSessionError } from "@relly/core/sessions/stale-session";
import { isWaiting, type SessionSaves } from "@/hooks/use-offline-scores";
import { withSavedMatch } from "@/lib/live-session";
import type { QueueDraft } from "@/lib/offline-queue";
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
  saves,
  describe,
}: {
  groupId: string;
  sessionId: string;
  drafts: SessionScoreDraftMap;
  changeDrafts: ChangeDrafts;
  writes: SessionWrites;
  saves: SessionSaves;
  /** What the offline queue shows for a match. */
  describe: (match: MatchScoreEntry) => Pick<QueueDraft, "title" | "sessionName"> & { readonly roundId: string };
}) {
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

  /** The latest score kept in the offline queue for a match. */
  const queuedScore = (matchId: string) => {
    for (const { write } of saves.entries.filter(isWaiting).reverse()) {
      if (write.kind === "match" && write.matchId === matchId) return write.score;
      const inRound = write.kind === "round" ? write.results.find((result) => result.matchId === matchId) : undefined;
      if (inRound) return inRound;
    }
    return undefined;
  };

  const scoresFor = (match: MatchScoreEntry): MatchScoreDraft => {
    const { team1Score, team2Score } = queuedScore(match.id) ?? match;
    return (
      drafts[match.id] ?? {
        team1: team1Score === null ? "" : String(team1Score),
        team2: team2Score === null ? "" : String(team2Score),
      }
    );
  };

  const save = async (match: MatchScoreEntry, scores: MatchScoreDraft) => {
    clearTimeout(timers.current[match.id]);
    if (match.status === "cancelled" || inFlight.current.has(match.id) || !isValidScorePair(scores)) return;
    const team1Score = Number(scores.team1);
    const team2Score = Number(scores.team2);
    const known = queuedScore(match.id) ?? (match.status === "completed" ? match : null);
    if (known && team1Score === known.team1Score && team2Score === known.team2Score) return;

    inFlight.current.add(match.id);
    setSavingIds(new Set(inFlight.current));
    setFieldErrors(({ [match.id]: _cleared, ...rest }) => rest);
    try {
      await queryClient.cancelQueries({ queryKey });
      const latest = queryClient
        .getQueryData<SessionSnapshotResponse>(queryKey)
        ?.startedRounds.flatMap((round) => round.matches)
        .find((item) => item.id === match.id);
      const { roundId, title, sessionName } = describe(match);
      const saved = await saves.save({
        groupId,
        sessionId,
        title,
        sessionName,
        scores: [{ team1: match.team1Names.join(" & "), team2: match.team2Names.join(" & "), team1Score, team2Score }],
        write: {
          kind: "match",
          roundId,
          matchId: match.id,
          score: { team1Score, team2Score, matchVersion: latest?.version ?? match.version },
        },
      });
      if (saved.status === "sent") {
        const { match: savedMatch } = saved;
        if (savedMatch) queryClient.setQueryData<SessionSnapshotResponse>(queryKey, (current) => withSavedMatch(current, savedMatch));
      }
      // Keep anything typed while the save was on its way.
      changeDrafts((current) => {
        const draft = current[match.id];
        return draft && (draft.team1 !== scores.team1 || draft.team2 !== scores.team2) ? current : withoutDraft(current, match.id);
      });
      setPickledMatchId(isPickleScore(team1Score, team2Score) ? match.id : null);
    } catch (failure) {
      const message = errorMessage(failure, "Couldn't save. Your score is still in the box: try again.");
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
    /** Saved on this phone and not sent yet. */
    isQueued: (match: MatchScoreEntry) => queuedScore(match.id) !== undefined,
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
