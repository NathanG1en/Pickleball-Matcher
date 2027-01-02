import { candidateKey, generateRound } from "../matchmaking/generate-round";
import type { TemporaryGroupState, TemporaryRound } from "./types";

/**
 * The rules of a quick session: made-up rosters, fair rounds and typed scores that live on one
 * device until saved. The PWA component and the mobile app both use these.
 */

export type CourtSize = 2 | 3 | 4;

export const QUICK_SESSION_NAME = "Quick Session";
export const MAX_QUICK_PLAYERS = 128;
const MAX_COURTS = 32;
const START_RATING = 1_000;

/** What has been typed on the setup form. */
export interface QuickSessionDraft {
  readonly playerNames: string;
  readonly courtCount: number;
  readonly courtSizes: readonly CourtSize[];
}

export const EMPTY_QUICK_DRAFT: QuickSessionDraft = { playerNames: "", courtCount: 1, courtSizes: [4] };

export const parsePlayerNames = (text: string): string[] =>
  text.split(/[\n,]/).map((name) => name.trim()).filter(Boolean);

export const courtSpots = (sizes: readonly number[]): number => sizes.reduce((sum, size) => sum + size, 0);

/** Fills each court with four where it can, leaving at least two players for every later court. */
export function defaultCourtSizes(playerCount: number, courtCount: number): CourtSize[] {
  let remaining = playerCount;
  return Array.from({ length: courtCount }, (_, index) => {
    const placesNeededForLaterCourts = (courtCount - index - 1) * 2;
    const size = Math.min(4, Math.max(2, remaining - placesNeededForLaterCourts)) as CourtSize;
    remaining -= size;
    return size;
  });
}

/** Typing names also picks the number of courts that fits them. */
export function draftWithNames(playerNames: string): QuickSessionDraft {
  const count = parsePlayerNames(playerNames).length;
  const courtCount = count < 2 ? 1 : Math.min(MAX_COURTS, Math.max(1, Math.floor(count / 4) + (count % 4 >= 2 ? 1 : 0)));
  return { playerNames, courtCount, courtSizes: defaultCourtSizes(count, courtCount) };
}

export const maxCourtsFor = (playerCount: number): number =>
  Math.max(1, Math.min(MAX_COURTS, Math.floor(playerCount / 2)));

/** The session the setup form describes, or null while it can't start. */
export function startQuickSession(draft: QuickSessionDraft, newId: () => string, name?: string): TemporaryGroupState | null {
  const names = parsePlayerNames(draft.playerNames);
  const courtPlayerCounts = draft.courtSizes.slice(0, draft.courtCount);
  if (names.length < 2 || names.length > MAX_QUICK_PLAYERS || courtSpots(courtPlayerCounts) > names.length) return null;
  return {
    name: (name || QUICK_SESSION_NAME).trim(),
    isPublic: false,
    courtPlayerCounts,
    players: names.map((playerName) => ({ id: newId(), name: playerName, rating: START_RATING })),
    rounds: [],
    currentRound: null,
  };
}

/** A late arrival sits out the round in progress. */
export function addPlayerToTemporaryState(
  state: TemporaryGroupState,
  rawName: string,
  id: string,
): { ok: true; state: TemporaryGroupState } | { ok: false; error: string } {
  const name = rawName.trim();
  if (!name) return { ok: false, error: "Enter a player name." };
  if (state.players.length >= MAX_QUICK_PLAYERS) return { ok: false, error: "Maximum of 128 players reached." };
  return {
    ok: true,
    state: {
      ...state,
      players: [...state.players, { id, name, rating: START_RATING }],
      currentRound: state.currentRound
        ? { ...state.currentRound, sitting: [...state.currentRound.sitting, id] }
        : null,
    },
  };
}

export type QuickRoundResult = { ok: true; round: TemporaryRound } | { ok: false; error: string };

/** The fairest lineup for a round, from who has played and sat out so far. */
export function proposeQuickRound(state: TemporaryGroupState, roundNumber: number, seed: number): QuickRoundResult {
  const games = new Map<string, number>();
  const singles = new Map<string, number>();
  const twoVsOne = new Map<string, number>();
  for (const round of state.rounds) {
    for (const court of round.courts) {
      const ids = [...court.team1, ...court.team2];
      const counts = ids.length === 2 ? singles : ids.length === 3 ? twoVsOne : games;
      for (const id of ids) counts.set(id, (counts.get(id) ?? 0) + 1);
    }
  }
  const lastRound = state.rounds.at(-1);
  // Singles and 2v1 count as sitting out, so those players get a doubles game next.
  const lastSitting = new Set([
    ...(lastRound?.sitting ?? []),
    ...(lastRound?.courts ?? []).flatMap(({ team1, team2 }) => (team1.length + team2.length < 4 ? [...team1, ...team2] : [])),
  ]);
  const result = generateRound({
    players: state.players.map((player) => ({
      ...player,
      gamesPlayed: games.get(player.id) ?? 0,
      eligibleRounds: state.rounds.length,
      satPreviousRound: lastSitting.has(player.id),
      timesPlayedSingles: singles.get(player.id) ?? 0,
      timesPlayed2v1: twoVsOne.get(player.id) ?? 0,
    })),
    courts: state.courtPlayerCounts.length,
    courtPlayerCounts: state.courtPlayerCounts,
    pairHistory: [],
    seed,
  });
  if (!result.ok) return { ok: false, error: result.error.message };
  const { courts, sitting } = result.value;
  return {
    ok: true,
    round: {
      roundNumber,
      seed: result.value.seed,
      courts: courts.map(({ courtNumber, team1, team2 }) => ({
        courtNumber, team1: [...team1], team2: [...team2], team1Score: null, team2Score: null,
      })),
      sitting: [...sitting],
    },
  };
}

/** Another lineup for the round in progress. Its typed scores are dropped. */
export function reshuffleQuickRound(state: TemporaryGroupState, nextSeed: () => number): QuickRoundResult {
  const { currentRound } = state;
  if (!currentRound) return { ok: false, error: "There is no round to reshuffle." };
  const currentKey = candidateKey(currentRound);
  for (let attempt = 0; attempt < 4; attempt += 1) {
    const proposal = proposeQuickRound(state, currentRound.roundNumber, nextSeed());
    if (!proposal.ok || candidateKey(proposal.round) !== currentKey) return proposal;
  }
  return { ok: false, error: "No alternative lineup was found. The current lineup remains the fairest available matchup." };
}

export const hasQuickScores = (round: TemporaryRound): boolean =>
  round.courts.some(({ team1Score, team2Score }) => team1Score !== null || team2Score !== null);

export const isQuickRoundScored = (round: TemporaryRound): boolean =>
  round.courts.every(({ team1Score, team2Score }) => team1Score !== null && team2Score !== null && team1Score !== team2Score);

/** Keeps a typed score; anything but a whole number of 0 or more clears the box. */
export function withQuickScore(state: TemporaryGroupState, courtIndex: number, team: 1 | 2, text: string): TemporaryGroupState {
  if (!state.currentRound) return state;
  const typed = text === "" ? null : Number(text);
  const score = typed !== null && Number.isSafeInteger(typed) && typed >= 0 ? typed : null;
  const courts = state.currentRound.courts.map((court, index) =>
    index === courtIndex ? { ...court, [team === 1 ? "team1Score" : "team2Score"]: score } : court,
  );
  return { ...state, currentRound: { ...state.currentRound, courts } };
}

/** Moves a fully scored round into the completed ones. */
export function commitQuickRound(state: TemporaryGroupState): TemporaryGroupState {
  if (!state.currentRound || !isQuickRoundScored(state.currentRound)) return state;
  return { ...state, rounds: [...state.rounds, state.currentRound], currentRound: null };
}

export const quickPlayerName = (players: TemporaryGroupState["players"], playerId: string): string =>
  players.find((player) => player.id === playerId)?.name ?? "Unknown player";

/** "2 courts · 8 playing · 1 sitting out" */
export function quickCourtSummary({ courtPlayerCounts, players }: TemporaryGroupState): string {
  const playing = courtSpots(courtPlayerCounts);
  const courts = courtPlayerCounts.length;
  return `${courts} court${courts === 1 ? "" : "s"} · ${playing} playing · ${players.length - playing} sitting out`;
}

/** "Doubles", or why the game isn't rated. */
export function quickCourtFormat({ team1, team2 }: { readonly team1: readonly string[]; readonly team2: readonly string[] }): string {
  const count = team1.length + team2.length;
  return count === 3 ? "2v1 · Unrated" : count === 2 ? "Singles · Unrated" : "Doubles";
}

export interface RosterNameMatch {
  readonly quickPlayer: { readonly id: string; readonly name: string };
  readonly rosterPlayer: { readonly id: string; readonly name: string };
}

/** Session players whose name is on the group's roster but who aren't linked to that member yet. */
export function unlinkedNameMatches(
  players: readonly { readonly id: string; readonly name: string }[],
  roster: readonly { readonly id: string; readonly name: string }[],
  mappings: Readonly<Record<string, string>>,
): RosterNameMatch[] {
  const key = (name: string) => name.trim().toLowerCase();
  return players.flatMap((quickPlayer) => {
    const rosterPlayer = roster.find((member) => key(member.name) === key(quickPlayer.name));
    return rosterPlayer && mappings[quickPlayer.id] !== rosterPlayer.id ? [{ quickPlayer, rosterPlayer }] : [];
  });
}
