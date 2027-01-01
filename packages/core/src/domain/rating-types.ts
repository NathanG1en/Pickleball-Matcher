/** Domain types (#290, re-exported from types.ts): Ratings and chemistry, rebuilt by replay */

export interface PlayerSynergyRecord {
  readonly accountId1: string;
  readonly accountId2: string;
  readonly matchesPlayed: number;
  readonly wins: number;
  readonly synergyScore: number;
  readonly weightSum?: number;
  readonly contributionSum?: number;
  readonly weightSqSum?: number;
  readonly updatedAt: Date;
}

export interface PairMatchSynergyResult {
  readonly accountIdA: string;
  readonly accountIdB: string;
  readonly won: boolean;
  readonly expectedWinProbability?: number;
  readonly ownScore?: number | null;
  readonly opponentScore?: number | null;
}

export interface ReplayMatch {
  readonly id: string;
  readonly groupId: string;
  /** True only for finalized normal rounds or completed Open Play games. */
  readonly synergyEligible?: boolean;
  readonly status: "completed" | "cancelled";
  readonly completedAt: Date;
  readonly team1: readonly string[];
  readonly team2: readonly string[];
  readonly team1Score: number;
  readonly team2Score: number;
}

export interface RatingSnapshot {
  readonly playerId: string;
  readonly ratingBefore: number;
  readonly ratingAfter: number;
}

export interface RatingReplayResult {
  readonly processedMatchIds: readonly string[];
  readonly playerRatings: ReadonlyMap<string, number>;
}
