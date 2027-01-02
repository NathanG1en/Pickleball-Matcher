import { useState } from "react";

import { createIdempotencyKey } from "@relly/core";
import {
  checkGameEntry,
  findDuplicateGame,
  optimisticGame,
  unratedMatchPlayers,
} from "@relly/core/open-play/game-entry";
import { areGamesDuplicate } from "@relly/core/sessions/duplicate-games";
import type { OpenPlayGame } from "@relly/core/open-play/open-play-games";
import { type SessionSaves } from "@/hooks/use-offline-scores";
import { useAuth } from "@/lib/auth-context";
import { requestError, type SessionCache } from "../session-data";
import type { GameEdit } from "./use-game-edit";
import type { GameForm } from "./use-game-form";

interface GameEntry {
  readonly team1PlayerIds: string[];
  readonly team2PlayerIds: string[];
  readonly team1Score: number;
  readonly team2Score: number;
}

const isPickleScore = (game: GameEntry) =>
  Math.max(game.team1Score, game.team2Score) === 11 && Math.min(game.team1Score, game.team2Score) === 0;

/**
 * Recording, editing and deleting games. A new or deleted game shows at once and goes back if
 * the server refuses it.
 */
export function useGameActions({
  groupId,
  sessionId,
  sessionName,
  saves,
  playerName,
  isViewerCheckedIn,
  presentPlayerIds,
  games,
  form,
  edit,
  cache,
  setError,
  showToast,
  onRecorded,
}: {
  readonly groupId: string;
  readonly sessionId: string;
  readonly sessionName: string;
  readonly saves: SessionSaves;
  readonly playerName: (playerId: string) => string;
  readonly isViewerCheckedIn: boolean;
  readonly presentPlayerIds: ReadonlySet<string>;
  readonly games: readonly OpenPlayGame[];
  readonly form: GameForm;
  readonly edit: GameEdit;
  readonly cache: SessionCache;
  readonly setError: (message: string | null) => void;
  readonly showToast: (message: string) => void;
  readonly onRecorded: () => void;
}) {
  const { api } = useAuth();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [duplicate, setDuplicate] = useState<GameEntry | null>(null);
  const [pickled, setPickled] = useState(false);

  const removeCachedGame = (matchId: string) =>
    cache.patch((data) => ({ ...data, games: (data.games ?? []).filter(({ game }) => game.id !== matchId) }));

  async function record(entry: GameEntry) {
    const { team1PlayerIds, team2PlayerIds, team1Score, team2Score } = entry;
    const localId = createIdempotencyKey("opt");
    setIsSubmitting(true);
    setPickled(false);
    form.setScores("", "");
    await cache.patch((data) => ({
      ...data,
      games: [
        ...(data.games ?? []),
        {
          game: optimisticGame(localId, sessionId, team1PlayerIds, team2PlayerIds, team1Score, team2Score, new Date()),
          matchPlayers: unratedMatchPlayers(localId, team1PlayerIds, team2PlayerIds),
        },
      ],
    }));
    try {
      const names = (playerIds: readonly string[]) => playerIds.map(playerName).join(" & ");
      const saved = await saves.save({
        groupId,
        sessionId,
        title: "Open play game",
        sessionName,
        scores: [{ team1: names(team1PlayerIds), team2: names(team2PlayerIds), team1Score, team2Score }],
        write: { kind: "game", ...entry },
      });
      form.rememberSubmitted({ matchType: form.matchType, team1PlayerIds, team2PlayerIds });
      if (saved.status === "queued") {
        // Shown with the scores waiting to be sent instead, until the server has it.
        await removeCachedGame(localId);
        showToast("Saved on this phone. It sends when you're back online.");
        onRecorded();
        return;
      }
      await cache.refresh();
      showToast("Game submitted successfully!");
      setPickled(isPickleScore(entry));
      onRecorded();
    } catch (error) {
      await removeCachedGame(localId);
      form.setScores(String(team1Score), String(team2Score));
      setError(requestError(error, "An unexpected error occurred while submitting game."));
      void cache.refresh();
    } finally {
      setIsSubmitting(false);
    }
  }

  /** The same game is already waiting in the offline queue. */
  const isQueued = (entry: GameEntry) =>
    saves.entries.some(({ write }) => write.kind === "game" && areGamesDuplicate(entry, write));

  async function submit() {
    setError(null);
    if (!isViewerCheckedIn) {
      setError("You must be checked in to this session to record games.");
      return;
    }
    const { slots } = form;
    const team1PlayerIds = form.hasT1P2 ? [slots.t1p1, slots.t1p2] : [slots.t1p1];
    const team2PlayerIds = form.hasT2P2 ? [slots.t2p1, slots.t2p2] : [slots.t2p1];
    const check = checkGameEntry(team1PlayerIds, team2PlayerIds, form.t1Score, form.t2Score, (id) =>
      presentPlayerIds.has(id),
    );
    if (!check.ok) {
      setError(check.error);
      return;
    }
    const entry = { team1PlayerIds, team2PlayerIds, team1Score: check.team1Score, team2Score: check.team2Score };
    if (findDuplicateGame(entry, games) || isQueued(entry)) setDuplicate(entry);
    else await record(entry);
  }

  async function saveEdit() {
    const { fields } = edit;
    if (!fields || isSaving) return;
    setError(null);
    const { game, slots } = fields;
    const team1PlayerIds = fields.hasT1P2 ? [slots.t1p1, slots.t1p2] : [slots.t1p1];
    const team2PlayerIds = fields.hasT2P2 ? [slots.t2p1, slots.t2p2] : [slots.t2p1];
    // A player already in the game may stay in it after leaving the session.
    const inGame = new Set([...game.team1PlayerIds, ...game.team2PlayerIds]);
    const check = checkGameEntry(team1PlayerIds, team2PlayerIds, fields.t1Score, fields.t2Score, (id) =>
      presentPlayerIds.has(id) || inGame.has(id),
    );
    if (!check.ok) {
      setError(check.error);
      return;
    }
    setIsSaving(true);
    try {
      await api.openPlay.updateGame(groupId, sessionId, game.id, {
        team1PlayerIds,
        team2PlayerIds,
        team1Score: check.team1Score,
        team2Score: check.team2Score,
      });
      await cache.refresh();
      setPickled(false);
      edit.stop();
      showToast("Game updated successfully!");
    } catch (error) {
      setError(requestError(error, "An unexpected error occurred while updating the game."));
    } finally {
      setIsSaving(false);
    }
  }

  return {
    isSubmitting,
    isSaving,
    duplicate,
    pickled,
    dismissPickled: () => setPickled(false),
    submit,
    saveEdit,
    cancelDuplicate: () => {
      setDuplicate(null);
      form.setScores("", "");
      showToast("Submission cancelled — game was already recorded.");
    },
    confirmDuplicate: () => {
      if (!duplicate) return;
      setDuplicate(null);
      void record(duplicate);
    },
    remove: async (matchId: string) => {
      setError(null);
      setPickled(false);
      await removeCachedGame(matchId);
      try {
        await api.openPlay.deleteGame(groupId, sessionId, matchId);
        showToast("Game deleted.");
      } catch (error) {
        setError(requestError(error, "An unexpected error occurred while deleting game."));
      }
      void cache.refresh();
    },
  };
}

export type GameActions = ReturnType<typeof useGameActions>;
