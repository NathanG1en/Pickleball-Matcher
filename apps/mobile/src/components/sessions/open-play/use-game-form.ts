import { useState } from "react";

import type { PlayerRecord } from "@relly/core";
import {
  EMPTY_SLOTS,
  assignSlot,
  canRotatePartners,
  formatSlots,
  pickWinnerScores,
  rotatePartners,
  scoreWinners,
  slotOptions,
  withoutPlayer,
  type GameSlot,
  type GameSlots,
  type OpenPlayMatchType,
  type SubmittedGame,
} from "@relly/core/open-play/game-slots";

/** The record-a-game form: format, player slots, scores and the Rotate cycle. */
export function useGameForm({
  viewerPlayerId,
  isViewerCheckedIn,
  players,
}: {
  readonly viewerPlayerId: string | null;
  readonly isViewerCheckedIn: boolean;
  readonly players: readonly PlayerRecord[];
}) {
  const viewerSlot = isViewerCheckedIn && viewerPlayerId ? viewerPlayerId : "";
  const [matchType, setMatchType] = useState<OpenPlayMatchType>("doubles");
  const [slots, setSlots] = useState<GameSlots>({ ...EMPTY_SLOTS, t1p1: viewerSlot });
  const [t1Score, setT1Score] = useState("");
  const [t2Score, setT2Score] = useState("");
  const [rotateBase, setRotateBase] = useState<[string, string, string, string] | null>(null);
  const [lastSubmitted, setLastSubmitted] = useState<SubmittedGame | null>(null);

  // Puts the viewer in the first slot once they check in.
  const [hasPlacedViewer, setHasPlacedViewer] = useState(Boolean(viewerSlot));
  if (!hasPlacedViewer && viewerSlot) {
    setHasPlacedViewer(true);
    if (!slots.t1p1) setSlots({ ...slots, t1p1: viewerSlot });
  }

  const { hasT1P2, hasT2P2 } = formatSlots(matchType);
  const setScores = (team1: string, team2: string) => {
    setT1Score(team1);
    setT2Score(team2);
  };

  return {
    matchType,
    slots,
    hasT1P2,
    hasT2P2,
    t1Score,
    t2Score,
    setT1Score,
    setT2Score,
    setScores,
    ...scoreWinners(t1Score, t2Score),
    canRotate: canRotatePartners(slots, lastSubmitted),
    optionsFor: (slot: GameSlot) => slotOptions(players, slots, hasT1P2, hasT2P2, slot),
    selectPlayer: (slot: GameSlot, playerId: string) => setSlots((prev) => assignSlot(prev, slot, playerId)),
    removePlayer: (playerId: string) => setSlots((prev) => withoutPlayer(prev, playerId)),
    changeMatchType: (next: OpenPlayMatchType) => {
      setMatchType(next);
      if (next === "singles") setSlots((prev) => ({ ...prev, t1p2: "", t2p2: "" }));
      else if (next === "2v1" && matchType !== "2v1") setSlots((prev) => ({ ...prev, t2p2: "" }));
    },
    selectWinner: (team: 1 | 2) => {
      const next = pickWinnerScores(team, t1Score, t2Score);
      setScores(next.t1Score, next.t2Score);
    },
    clear: () => {
      setSlots({ ...EMPTY_SLOTS, t1p1: viewerSlot });
      setScores("", "");
      setRotateBase(null);
    },
    /** Moves to the next partner split; false when there aren't four players. */
    rotate: (): boolean => {
      const next = rotatePartners(slots, rotateBase, lastSubmitted, viewerPlayerId);
      if (!next) return false;
      setRotateBase(next.base);
      setSlots(next.slots);
      setScores("", "");
      return true;
    },
    rememberSubmitted: setLastSubmitted,
  };
}

export type GameForm = ReturnType<typeof useGameForm>;
