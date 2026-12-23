import { areGamesDuplicate } from "@/lib/sessions/duplicate-games";
import type { MatchPlayerRecord, SessionGameRecord } from "@/lib/domain/types";
import type { OpenPlayGame } from "./open-play-games";

/**
 * Checking an open play game before it is recorded or edited, and the records the screen shows
 * for it until the server answers (#291).
 */

export type GameEntryCheck =
  | { readonly ok: true; readonly team1Score: number; readonly team2Score: number }
  | { readonly ok: false; readonly error: string };

/**
 * Every slot filled, nobody twice, everyone allowed to play (`canPlay`), and two different
 * non-negative whole-number scores.
 */
export function checkGameEntry(
  team1Ids: readonly string[],
  team2Ids: readonly string[],
  team1ScoreText: string,
  team2ScoreText: string,
  canPlay: (playerId: string) => boolean,
): GameEntryCheck {
  if (team1Ids.some((id) => !id) || team2Ids.some((id) => !id)) {
    return { ok: false, error: "Please select all players for both teams." };
  }
  const allSelected = [...team1Ids, ...team2Ids];
  if (new Set(allSelected).size !== allSelected.length) {
    return { ok: false, error: "A player cannot be selected more than once in the same game." };
  }
  if (allSelected.some((id) => !canPlay(id))) {
    return { ok: false, error: "All players in a game must be currently checked in to the open play session." };
  }
  const team1Score = parseInt(team1ScoreText, 10);
  const team2Score = parseInt(team2ScoreText, 10);
  if (isNaN(team1Score) || isNaN(team2Score) || team1Score < 0 || team2Score < 0) {
    return { ok: false, error: "Please enter valid scores (non-negative whole numbers)." };
  }
  if (team1Score === team2Score) {
    return { ok: false, error: "Scores cannot be tied. Enter two different scores." };
  }
  return { ok: true, team1Score, team2Score };
}

/** The first completed game with the same players and score, and its 1-based game number. */
export function findDuplicateGame(
  candidate: { team1PlayerIds: readonly string[]; team2PlayerIds: readonly string[]; team1Score: number; team2Score: number },
  games: readonly OpenPlayGame[],
): { readonly gameNumber: number; readonly game: OpenPlayGame } | null {
  for (let i = 0; i < games.length; i++) {
    const m = games[i];
    if (m.status !== "completed" || m.team1Score === null || m.team2Score === null) continue;
    if (areGamesDuplicate(candidate, m)) {
      return { gameNumber: i + 1, game: m };
    }
  }
  return null;
}

/** The match players for a game's two teams, with no rating change yet. */
export function unratedMatchPlayers(matchId: string, team1Ids: readonly string[], team2Ids: readonly string[]): MatchPlayerRecord[] {
  return [
    ...team1Ids.map((p) => ({ matchId, playerId: p, team: 1 as const, ratingBefore: null, ratingAfter: null })),
    ...team2Ids.map((p) => ({ matchId, playerId: p, team: 2 as const, ratingBefore: null, ratingAfter: null })),
  ];
}

/** The game shown at once while it is being recorded. Only doubles is rated. */
export function optimisticGame(
  id: string,
  sessionId: string,
  team1Ids: readonly string[],
  team2Ids: readonly string[],
  team1Score: number,
  team2Score: number,
  completedAt: Date,
): SessionGameRecord {
  return {
    id,
    sessionId,
    courtNumber: 1,
    status: "completed",
    team1Score,
    team2Score,
    completedAt,
    version: 1,
    rated: team1Ids.length === 2 && team2Ids.length === 2,
  };
}
