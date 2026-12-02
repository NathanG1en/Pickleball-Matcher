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
 * Maps each qualified player's ID to their 1-based group leaderboard rank.
 * Players with fewer than {@link MIN_GROUP_LEADERBOARD_GAMES} games are omitted.
 */
export function getGroupLeaderboardRankMap(players: readonly PlayerRecord[]): Map<string, number> {
  const map = new Map<string, number>();
  getGroupLeaderboardPlayers(players).forEach((player, index) => {
    map.set(player.id, index + 1);
  });
  return map;
}

