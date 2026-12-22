"use client";

import { useMemo, useState } from "react";

import type { PlayerRecord } from "@/lib/domain/types";
import type { OpenPlayGame } from "@/lib/open-play/open-play-games";
import {
  EMPTY_SLOTS,
  assignSlot,
  editFormatSlots,
  editValuesFor,
  editablePlayers,
  slotOptions,
  type GameSlot,
  type GameSlots,
  type OpenPlayMatchType,
} from "@/lib/open-play/game-slots";

/**
 * The edit-a-recorded-game form's state (#233): which game is open, its format, players and
 * scores, and whether a save is in flight.
 */
export function useOpenPlayGameEdit({
  checkedInPlayers,
  games,
  playerMap,
}: {
  readonly checkedInPlayers: readonly PlayerRecord[];
  readonly games: readonly OpenPlayGame[];
  readonly playerMap: ReadonlyMap<string, PlayerRecord>;
}) {
  const [editingMatchId, setEditingMatchId] = useState<string | null>(null);
  const [editMatchType, setEditMatchType] = useState<OpenPlayMatchType>("doubles");
  const [soloTeam, setSoloTeam] = useState<1 | 2>(2);
  const [slots, setSlots] = useState<GameSlots>(EMPTY_SLOTS);
  const [editT1Score, setEditT1Score] = useState("");
  const [editT2Score, setEditT2Score] = useState("");
  const [isSavingEdit, setIsSavingEdit] = useState(false);

  const { hasT1P2: editHasT1P2, hasT2P2: editHasT2P2 } = editFormatSlots(editMatchType, soloTeam);

  const selectablePlayers = useMemo(
    () => editablePlayers(checkedInPlayers, editingMatchId ? games.find((m) => m.id === editingMatchId) : undefined, playerMap),
    [checkedInPlayers, editingMatchId, games, playerMap],
  );

  const startEdit = (game: OpenPlayGame) => {
    const values = editValuesFor(game);
    setEditingMatchId(game.id);
    setEditMatchType(values.matchType);
    setSoloTeam(values.soloTeam);
    setSlots(values.slots);
    setEditT1Score(values.t1Score);
    setEditT2Score(values.t2Score);
  };

  return {
    editingMatchId,
    editMatchType,
    editT1p1: slots.t1p1,
    editT1p2: slots.t1p2,
    editT2p1: slots.t2p1,
    editT2p2: slots.t2p2,
    editHasT1P2,
    editHasT2P2,
    editT1Score,
    editT2Score,
    setEditT1Score,
    setEditT2Score,
    isSavingEdit,
    setIsSavingEdit,
    startEdit,
    stopEdit: () => setEditingMatchId(null),
    selectPlayer: (slot: GameSlot, playerId: string) => setSlots((prev) => assignSlot(prev, slot, playerId)),
    getSlotOptions: (slot: GameSlot) => slotOptions(selectablePlayers, slots, editHasT1P2, editHasT2P2, slot),
    pickDoubles: () => setEditMatchType("doubles"),
    pickSingles: () => {
      setEditMatchType("singles");
      setSlots((prev) => ({ ...prev, t1p2: "", t2p2: "" }));
    },
    pick2v1: () => {
      if (editMatchType !== "2v1") {
        setEditMatchType("2v1");
        setSoloTeam(2);
        setSlots((prev) => ({ ...prev, t2p2: "" }));
      }
    },
  };
}
