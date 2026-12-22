import type { PlayerRecord } from "@/lib/domain/types";

/**
 * The four player slots of an open play game form (#233), shared by the record-a-game form and
 * the edit form. A slot is empty when it holds "". Pure, so the forms' hooks only hold state.
 */

export type GameSlot = "t1p1" | "t1p2" | "t2p1" | "t2p2";
export type GameSlots = Readonly<Record<GameSlot, string>>;
export type OpenPlayMatchType = "doubles" | "singles" | "2v1";

export const EMPTY_SLOTS: GameSlots = { t1p1: "", t1p2: "", t2p1: "", t2p2: "" };

const SLOTS: readonly GameSlot[] = ["t1p1", "t1p2", "t2p1", "t2p2"];

/**
 * Whether another slot already holds this player. The second slot on a side only counts while
 * that side has two players.
 */
export function isSelectedElsewhere(
  slots: GameSlots,
  hasT1P2: boolean,
  hasT2P2: boolean,
  playerId: string,
  currentSlot: GameSlot,
): boolean {
  if (!playerId) return false;
  if (currentSlot !== "t1p1" && slots.t1p1 === playerId) return true;
  if (currentSlot !== "t1p2" && hasT1P2 && slots.t1p2 === playerId) return true;
  if (currentSlot !== "t2p1" && slots.t2p1 === playerId) return true;
  if (currentSlot !== "t2p2" && hasT2P2 && slots.t2p2 === playerId) return true;
  return false;
}

/** Puts a player in a slot, taking them out of any other slot (hidden ones included). */
export function assignSlot(slots: GameSlots, slot: GameSlot, playerId: string): GameSlots {
  const next = { ...slots };
  if (playerId) {
    for (const other of SLOTS) {
      if (other !== slot && next[other] === playerId) next[other] = "";
    }
  }
  next[slot] = playerId;
  return next;
}

/** Empties every slot holding this player. */
export function withoutPlayer(slots: GameSlots, playerId: string): GameSlots {
  const next = { ...slots };
  for (const slot of SLOTS) {
    if (next[slot] === playerId) next[slot] = "";
  }
  return next;
}

/** The choices for one slot's picker, marking players already picked elsewhere. */
export function slotOptions(
  players: readonly PlayerRecord[],
  slots: GameSlots,
  hasT1P2: boolean,
  hasT2P2: boolean,
  slot: GameSlot,
): { id: string; name: string; selectedElsewhere: boolean }[] {
  return players.map((p) => ({
    id: p.id,
    name: p.name,
    selectedElsewhere: isSelectedElsewhere(slots, hasT1P2, hasT2P2, p.id, slot),
  }));
}

/**
 * Which side the typed scores say won. With only one score typed, 11 or more wins; with both,
 * the higher. Ties and empty scores win for neither.
 */
export function scoreWinners(t1Score: string, t2Score: string): { isT1Winner: boolean; isT2Winner: boolean } {
  const parsedT1 = parseInt(t1Score, 10);
  const parsedT2 = parseInt(t2Score, 10);
  return {
    isT1Winner: !isNaN(parsedT1) && (isNaN(parsedT2) ? parsedT1 >= 11 : parsedT1 > parsedT2),
    isT2Winner: !isNaN(parsedT2) && (isNaN(parsedT1) ? parsedT2 >= 11 : parsedT2 > parsedT1),
  };
}

/** Tapping Win on a side: it gets 11, and the other side's score clears if it was 11 or more. */
export function pickWinnerScores(team: 1 | 2, t1Score: string, t2Score: string): { t1Score: string; t2Score: string } {
  if (team === 1) {
    return { t1Score: "11", t2Score: parseInt(t2Score, 10) >= 11 ? "" : t2Score };
  }
  return { t1Score: parseInt(t1Score, 10) >= 11 ? "" : t1Score, t2Score: "11" };
}

/** The last game recorded from this device, which Rotate falls back to when the form is empty. */
export interface SubmittedGame {
  readonly matchType: OpenPlayMatchType;
  readonly team1PlayerIds: readonly string[];
  readonly team2PlayerIds: readonly string[];
}

type FourPlayers = [string, string, string, string];

function rotationPlayers(slots: GameSlots, lastSubmitted: SubmittedGame | null): FourPlayers | null {
  if (slots.t1p1 && slots.t1p2 && slots.t2p1 && slots.t2p2) return [slots.t1p1, slots.t1p2, slots.t2p1, slots.t2p2];
  if (
    lastSubmitted &&
    lastSubmitted.matchType === "doubles" &&
    lastSubmitted.team1PlayerIds.length === 2 &&
    lastSubmitted.team2PlayerIds.length === 2
  ) {
    return [
      lastSubmitted.team1PlayerIds[0],
      lastSubmitted.team1PlayerIds[1],
      lastSubmitted.team2PlayerIds[0],
      lastSubmitted.team2PlayerIds[1],
    ];
  }
  return null;
}

/** Rotate is offered once four players are picked, or the last game recorded here was doubles. */
export function canRotatePartners(slots: GameSlots, lastSubmitted: SubmittedGame | null): boolean {
  return rotationPlayers(slots, lastSubmitted) !== null;
}

/**
 * The next partner split for the same four players. The first player of the rotation (the
 * viewer when they're playing) keeps their place and cycles through the other three as partner:
 * p2, then p3, then p4. The rotation's order is kept in `base` until the four players change.
 * Null when there aren't four players to rotate.
 */
export function rotatePartners(
  slots: GameSlots,
  base: FourPlayers | null,
  lastSubmitted: SubmittedGame | null,
  viewerPlayerId: string | null,
): { slots: GameSlots; base: FourPlayers } | null {
  const current4 = rotationPlayers(slots, lastSubmitted);
  if (!current4) return null;

  const currentSet = new Set(current4);
  let nextBase = base;
  if (!nextBase || nextBase.length !== 4 || nextBase.some((id) => !currentSet.has(id))) {
    let [p1, p2, p3, p4] = current4;
    if (viewerPlayerId && current4.includes(viewerPlayerId) && p1 !== viewerPlayerId) {
      const remaining = current4.filter((id) => id !== viewerPlayerId);
      p1 = viewerPlayerId;
      [p2, p3, p4] = remaining;
    }
    nextBase = [p1, p2, p3, p4];
  }

  const [p1, p2, p3, p4] = nextBase;
  let currentPartner: string;
  if (slots.t1p1 === p1) currentPartner = slots.t1p2;
  else if (slots.t1p2 === p1) currentPartner = slots.t1p1;
  else if (slots.t2p1 === p1) currentPartner = slots.t2p2;
  else if (slots.t2p2 === p1) currentPartner = slots.t2p1;
  else currentPartner = p2;

  const next: GameSlots =
    currentPartner === p2
      ? { t1p1: p1, t1p2: p3, t2p1: p2, t2p2: p4 }
      : currentPartner === p3
        ? { t1p1: p1, t1p2: p4, t2p1: p2, t2p2: p3 }
        : { t1p1: p1, t1p2: p2, t2p1: p3, t2p2: p4 };
  return { slots: next, base: nextBase };
}

/** Which slots a format uses on the record-a-game form: doubles 2v2, singles 1v1, 2v1 with team 2 alone. */
export function formatSlots(matchType: OpenPlayMatchType): { hasT1P2: boolean; hasT2P2: boolean } {
  return { hasT1P2: matchType === "doubles" || matchType === "2v1", hasT2P2: matchType === "doubles" };
}

/** Which slots the edit form uses. A 2v1 game can have either side alone. */
export function editFormatSlots(matchType: OpenPlayMatchType, soloTeam: 1 | 2): { hasT1P2: boolean; hasT2P2: boolean } {
  return {
    hasT1P2: matchType === "doubles" || (matchType === "2v1" && soloTeam === 2),
    hasT2P2: matchType === "doubles" || (matchType === "2v1" && soloTeam === 1),
  };
}

/** The edit form's starting values for a recorded game: its format from the side sizes, its players and scores. */
export function editValuesFor(game: {
  readonly team1PlayerIds: readonly string[];
  readonly team2PlayerIds: readonly string[];
  readonly team1Score: number | null;
  readonly team2Score: number | null;
}): { matchType: OpenPlayMatchType; soloTeam: 1 | 2; slots: GameSlots; t1Score: string; t2Score: string } {
  const t1Len = game.team1PlayerIds.length;
  const t2Len = game.team2PlayerIds.length;
  const format: { matchType: OpenPlayMatchType; soloTeam: 1 | 2 } =
    t1Len === 1 && t2Len === 1
      ? { matchType: "singles", soloTeam: 2 }
      : t1Len + t2Len === 3
        ? { matchType: "2v1", soloTeam: t1Len === 1 ? 1 : 2 }
        : { matchType: "doubles", soloTeam: 2 };
  return {
    ...format,
    slots: {
      t1p1: game.team1PlayerIds[0] ?? "",
      t1p2: game.team1PlayerIds[1] ?? "",
      t2p1: game.team2PlayerIds[0] ?? "",
      t2p2: game.team2PlayerIds[1] ?? "",
    },
    t1Score: String(game.team1Score ?? ""),
    t2Score: String(game.team2Score ?? ""),
  };
}

/**
 * Who can be picked when editing a game: everyone checked in, plus anyone in the game who has
 * since left, sorted by name.
 */
export function editablePlayers(
  checkedInPlayers: readonly PlayerRecord[],
  game: { readonly team1PlayerIds: readonly string[]; readonly team2PlayerIds: readonly string[] } | undefined,
  playerMap: ReadonlyMap<string, PlayerRecord>,
): readonly PlayerRecord[] {
  if (!game) return checkedInPlayers;
  const ids = new Set(checkedInPlayers.map((p) => p.id));
  const list = [...checkedInPlayers];
  for (const pid of [...game.team1PlayerIds, ...game.team2PlayerIds]) {
    if (!ids.has(pid)) {
      const p = playerMap.get(pid);
      if (p) {
        ids.add(p.id);
        list.push(p);
      }
    }
  }
  return list.sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: "base" }));
}
