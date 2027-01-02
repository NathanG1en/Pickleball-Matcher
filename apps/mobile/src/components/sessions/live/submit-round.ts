import type { LineupInput, MatchScoreInput, RellyApiClient } from "@relly/api-client";

export interface RoundSubmission {
  readonly groupId: string;
  readonly sessionId: string;
  readonly sessionVersion: number;
  readonly roundId: string;
  readonly roundVersion: number;
  /** Scores typed on this phone that the server does not have yet. */
  readonly results: readonly MatchScoreInput[];
  /** The next lineup shown in Up Next, or none when the server should choose. */
  readonly nextLineup: LineupInput | null;
  /** Stop on the proposed lineup instead of starting it (the Matchup Confirmation setting). */
  readonly reviewNext: boolean;
}

/**
 * The only place the app sends a finished round. Offline sending (#353) belongs here: queue the
 * submission when there is no connection, and replay it from `offline-queue.ts`.
 */
export async function submitRound(api: RellyApiClient, round: RoundSubmission): Promise<void> {
  if (round.reviewNext) {
    await api.sessions.completeRound(round.groupId, round.sessionId, {
      roundId: round.roundId,
      expectedVersion: round.roundVersion,
      results: round.results,
    });
    return;
  }
  await api.sessions.advanceRound(round.groupId, round.sessionId, {
    roundId: round.roundId,
    roundVersion: round.roundVersion,
    sessionVersion: round.sessionVersion,
    results: round.results,
    proposal: round.nextLineup ?? undefined,
  });
}
