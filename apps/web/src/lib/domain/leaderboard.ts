import type { PlayerRecord } from "./types";

export const MIN_GROUP_LEADERBOARD_GAMES = 5;

/**
 * Returns roster players who qualify for the group leaderboard
 * (at least {@link MIN_GROUP_LEADERBOARD_GAMES} rated games played),
 * sorted by rating descending, then games played descending, then name ascending.
 */
export function getGroupLeaderboardPlayers(players: readonly PlayerRecord[]): PlayerRecord[] {
  return players
    .filter((player) => (player.ratedGamesPlayed ?? 0) >= MIN_GROUP_LEADERBOARD_GAMES)
    .sort((a, b) => {
      if (b.rating !== a.rating) return b.rating - a.rating;
      return (b.ratedGamesPlayed ?? 0) - (a.ratedGamesPlayed ?? 0) || a.name.localeCompare(b.name);
    });
}

/**
 * Maps each qualified player's ID to their 1-based group leaderboard rank
 * using standard competition ranking (ties share the same rank, and the next
 * distinct rating skips accordingly, e.g. 1, 2, 2, 4).
 * Players with fewer than {@link MIN_GROUP_LEADERBOARD_GAMES} games are omitted.
 */
export function getGroupLeaderboardRankMap(players: readonly PlayerRecord[]): Map<string, number> {
  const map = new Map<string, number>();
  const sorted = getGroupLeaderboardPlayers(players);
  let currentRank = 1;
  sorted.forEach((player, index) => {
    if (index > 0 && player.rating !== sorted[index - 1].rating) {
      currentRank = index + 1;
    }
    map.set(player.id, currentRank);
  });
  return map;
}

