import type { ReplayRepository } from "@/lib/domain/repositories";
import type { PlayerRecord, ReplayMatch, RatingReplayResult, RatingSnapshot } from "@/lib/domain/types";
import { rateMatch } from "@/lib/matchmaking/rating";
import { competitorKey } from "@/lib/domain/competitor";

export function calculateRatingReplay(
  players: readonly PlayerRecord[],
  history: readonly ReplayMatch[],
) {
  const playerMap = new Map(players.map((player) => [player.id, player]));
  // Every roster row of one competitor shares a single rating state (#229).
  const keyOf = (playerId: string) => {
    const player = playerMap.get(playerId);
    return player ? competitorKey(player) : playerId;
  };

  const entityStates = new Map<string, { rating: number; ratedGamesPlayed: number; lastMatchAt: Date | null }>();
  for (const player of players) {
    const key = competitorKey(player);
    if (!entityStates.has(key)) {
      entityStates.set(key, {
        rating: player.initialRating,
        ratedGamesPlayed: 0,
        lastMatchAt: null,
      });
    }
  }

  const matches = history
    .filter((match) => match.status === "completed")
    .toSorted(
      (first, second) =>
        first.completedAt.getTime() - second.completedAt.getTime() ||
        first.id.localeCompare(second.id),
    );
  const snapshots = new Map<string, readonly RatingSnapshot[]>();

  for (const match of matches) {
    if (match.team1.length !== 2 || match.team2.length !== 2) {
      continue;
    }
    const team1 = match.team1.map((playerId) => {
      const state = entityStates.get(keyOf(playerId)) ?? { rating: 1_000, ratedGamesPlayed: 0, lastMatchAt: null };
      return {
        id: playerId,
        rating: state.rating,
        ratedGames: state.ratedGamesPlayed,
        lastMatchAt: state.lastMatchAt,
      };
    }) as [
      { id: string; rating: number; ratedGames: number; lastMatchAt: Date | null },
      { id: string; rating: number; ratedGames: number; lastMatchAt: Date | null },
    ];
    const team2 = match.team2.map((playerId) => {
      const state = entityStates.get(keyOf(playerId)) ?? { rating: 1_000, ratedGamesPlayed: 0, lastMatchAt: null };
      return {
        id: playerId,
        rating: state.rating,
        ratedGames: state.ratedGamesPlayed,
        lastMatchAt: state.lastMatchAt,
      };
    }) as [
      { id: string; rating: number; ratedGames: number; lastMatchAt: Date | null },
      { id: string; rating: number; ratedGames: number; lastMatchAt: Date | null },
    ];
    const updates = rateMatch({
      team1,
      team2,
      winner: match.team1Score > match.team2Score ? 1 : 2,
      team1Score: match.team1Score,
      team2Score: match.team2Score,
      completedAt: match.completedAt,
    });
    snapshots.set(
      match.id,
      updates.map((update) => ({
        playerId: update.playerId,
        ratingBefore: update.ratingBefore,
        ratingAfter: update.ratingAfter,
      })),
    );
    for (const update of updates) {
      const key = keyOf(update.playerId);
      const playerState = entityStates.get(key) ?? { rating: update.ratingBefore, ratedGamesPlayed: 0, lastMatchAt: null };
      entityStates.set(key, {
        rating: update.ratingAfter,
        ratedGamesPlayed: playerState.ratedGamesPlayed + 1,
        lastMatchAt: match.completedAt,
      });
    }
  }

  const updatedPlayers = players.map((player) => {
    const state = entityStates.get(competitorKey(player)) ?? { rating: player.initialRating, ratedGamesPlayed: 0, lastMatchAt: null };
    return {
      id: player.id,
      competitorId: competitorKey(player),
      accountId: player.accountId,
      guestAccountId: player.guestAccountId,
      rating: state.rating,
      ratedGamesPlayed: state.ratedGamesPlayed,
    };
  });

  return { players: updatedPlayers, snapshots, processedMatchIds: matches.map(match => match.id) };
}

export async function replayRatings(
  groupId: string,
  repository: ReplayRepository,
): Promise<RatingReplayResult> {
  const players = await repository.listPlayers(undefined, { includeInactive: true });
  const matches = await repository.listReplayMatches();
  const replay = calculateRatingReplay(players, matches);
  await repository.replaceRatingState(groupId, replay.players, replay.snapshots);
  const matchGroups = new Map(matches.map(match => [match.id, match.groupId]));
  const ratings = new Map(replay.players.map(player => [player.id, player.rating]));

  return {
    processedMatchIds: replay.processedMatchIds.filter(id => !groupId || matchGroups.get(id) === groupId),
    playerRatings: new Map(
      players
        .filter((player) => !groupId || player.groupId === groupId)
        .map((player) => {
          return [player.id, ratings.get(player.id) ?? player.initialRating];
        }),
    ),
  };
}
