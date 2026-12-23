"use client";

import { useState } from "react";

import type { PlayerRecord } from "@/lib/domain/types";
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
} from "@/lib/open-play/game-slots";

/**
 * The record-a-game form's state (#233): format, the four player slots, both scores and the
 * Rotate cycle. The viewer is put in the first slot once they're checked in.
 */
export function useOpenPlayGameForm({
  initialMatchType,
  viewerPlayerId,
  presentPlayerIds,
  selectablePlayers,
}: {
  readonly initialMatchType: OpenPlayMatchType;
  readonly viewerPlayerId: string | null;
  readonly presentPlayerIds: ReadonlySet<string>;
  readonly selectablePlayers: readonly PlayerRecord[];
}) {
  const isViewerPresent = Boolean(viewerPlayerId && presentPlayerIds.has(viewerPlayerId));

  const [matchType, setMatchType] = useState<OpenPlayMatchType>(initialMatchType);
  const [slots, setSlots] = useState<GameSlots>(() => ({
    ...EMPTY_SLOTS,
    t1p1: isViewerPresent && viewerPlayerId ? viewerPlayerId : "",
  }));
  const [t1Score, setT1Score] = useState("");
  const [t2Score, setT2Score] = useState("");
  const [rotateBase, setRotateBase] = useState<[string, string, string, string] | null>(null);
  // The most recent game recorded from this device, which Rotate can start from.
  const [lastSubmittedGame, setLastSubmittedGame] = useState<SubmittedGame | null>(null);

  const [hasSetInitialViewer, setHasSetInitialViewer] = useState(isViewerPresent);
  if (!hasSetInitialViewer && isViewerPresent && viewerPlayerId) {
    setHasSetInitialViewer(true);
    if (!slots.t1p1) setSlots({ ...slots, t1p1: viewerPlayerId });
  }

  const { hasT1P2, hasT2P2 } = formatSlots(matchType);
  const { isT1Winner, isT2Winner } = scoreWinners(t1Score, t2Score);

  const changeMatchType = (nextType: OpenPlayMatchType) => {
    setMatchType(nextType);
    if (nextType === "singles") {
      setSlots((prev) => ({ ...prev, t1p2: "", t2p2: "" }));
    } else if (nextType === "2v1" && matchType !== "2v1") {
      setSlots((prev) => ({ ...prev, t2p2: "" }));
    }
  };

  const selectWinner = (team: 1 | 2) => {
    const next = pickWinnerScores(team, t1Score, t2Score);
    setT1Score(next.t1Score);
    setT2Score(next.t2Score);
  };

  const clearScores = () => {
    setT1Score("");
    setT2Score("");
  };

  /** Empties the form, keeping the viewer in the first slot while they're checked in. */
  const clearSlots = () => {
    setSlots({ ...EMPTY_SLOTS, t1p1: isViewerPresent && viewerPlayerId ? viewerPlayerId : "" });
    clearScores();
    setRotateBase(null);
  };

  /** Moves to the next partner split and clears the scores; false when there aren't four players. */
  const rotate = (): boolean => {
    const next = rotatePartners(slots, rotateBase, lastSubmittedGame, viewerPlayerId);
    if (!next) return false;
    if (next.base !== rotateBase) setRotateBase(next.base);
    setSlots(next.slots);
    clearScores();
    return true;
  };

  return {
    matchType,
    ...slots,
    hasT1P2,
    hasT2P2,
    t1Score,
    t2Score,
    setT1Score,
    setT2Score,
    clearScores,
    isT1Winner,
    isT2Winner,
    canRotate: canRotatePartners(slots, lastSubmittedGame),
    changeMatchType,
    selectPlayer: (slot: GameSlot, playerId: string) => setSlots((prev) => assignSlot(prev, slot, playerId)),
    getSlotOptions: (slot: GameSlot) => slotOptions(selectablePlayers, slots, hasT1P2, hasT2P2, slot),
    selectWinner,
    clearSlots,
    rotate,
    /** Takes a player who left out of the form. */
    removePlayer: (playerId: string) => setSlots((prev) => withoutPlayer(prev, playerId)),
    rememberSubmitted: setLastSubmittedGame,
  };
}
