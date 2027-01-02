import { useState } from "react";

import type { PlayerRecord } from "@relly/core";
import {
  assignSlot,
  editFormatSlots,
  editValuesFor,
  editablePlayers,
  slotOptions,
  type GameSlot,
  type OpenPlayMatchType,
} from "@relly/core/open-play/game-slots";
import type { OpenPlayGame } from "@relly/core/open-play/open-play-games";

type Draft = ReturnType<typeof editValuesFor> & { readonly game: OpenPlayGame };

/** The recorded game open for editing, and its format, players and scores. */
export function useGameEdit(
  checkedInPlayers: readonly PlayerRecord[],
  playerMap: ReadonlyMap<string, PlayerRecord>,
) {
  const [draft, setDraft] = useState<Draft | null>(null);
  const change = (update: (prev: Draft) => Partial<Draft>) =>
    setDraft((prev) => (prev ? { ...prev, ...update(prev) } : prev));

  const fields = draft
    ? { ...draft, ...editFormatSlots(draft.matchType, draft.soloTeam) }
    : null;
  const players = editablePlayers(checkedInPlayers, draft?.game, playerMap);

  return {
    fields,
    start: (game: OpenPlayGame) => setDraft({ game, ...editValuesFor(game) }),
    stop: () => setDraft(null),
    optionsFor: (slot: GameSlot) =>
      fields ? slotOptions(players, fields.slots, fields.hasT1P2, fields.hasT2P2, slot) : [],
    selectPlayer: (slot: GameSlot, playerId: string) =>
      change((prev) => ({ slots: assignSlot(prev.slots, slot, playerId) })),
    setT1Score: (t1Score: string) => change(() => ({ t1Score })),
    setT2Score: (t2Score: string) => change(() => ({ t2Score })),
    changeMatchType: (matchType: OpenPlayMatchType) =>
      change((prev) => {
        if (matchType === prev.matchType) return {};
        if (matchType === "singles") return { matchType, slots: { ...prev.slots, t1p2: "", t2p2: "" } };
        if (matchType === "2v1") return { matchType, soloTeam: 2, slots: { ...prev.slots, t2p2: "" } };
        return { matchType };
      }),
  };
}

export type GameEdit = ReturnType<typeof useGameEdit>;
