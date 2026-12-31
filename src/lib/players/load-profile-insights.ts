import type { DomainRepository } from "@/lib/domain/repositories";
import type { PlayerRecapMatch, PlayerSessionHistoryRecord } from "@/lib/domain/types";
import { computeProfileInsights, type ProfileInsights } from "@/lib/players/profile-insights";
import {
  computePersonalStatsDashboard,
  type PersonalStatsDashboardData,
} from "@/lib/players/stats-dashboard";

export interface LoadedProfileAnalytics {
  readonly insights: ProfileInsights;
  readonly dashboard: PersonalStatsDashboardData;
}

/**
 * Loads the player's completed matches across all years present in their session history
 * plus partner synergies (only when permitted), and computes both profile insights
 * and the multi-range (7d/30d/90d/all) personal stats dashboard.
 */
export async function loadProfileInsights({
  repository,
  accountId,
  history,
  startingRating,
  includeMatches,
  includeSynergies,
  now = new Date(),
}: {
  repository: Pick<DomainRepository, "listPlayerRecapMatches" | "listPairSynergies">;
  accountId: string;
  history: readonly PlayerSessionHistoryRecord[];
  startingRating: number;
  includeMatches: boolean;
  includeSynergies: boolean;
  now?: Date;
}): Promise<LoadedProfileAnalytics> {
  const matches: PlayerRecapMatch[] = [];
  if (includeMatches) {
    const years = new Set<number>([now.getUTCFullYear()]);
    for (const session of history) {
      years.add(session.startedAt.getUTCFullYear());
    }
    const perYear = await Promise.all(
      [...years].map((year) =>
        repository.listPlayerRecapMatches(accountId, year).catch(() => []),
      ),
    );
    const seen = new Set<string>();
    for (const match of perYear.flat()) {
      if (seen.has(match.matchId)) continue;
      seen.add(match.matchId);
      matches.push(match);
    }
  }

  let synergies = [] as Awaited<ReturnType<typeof repository.listPairSynergies>>;
  if (includeSynergies && matches.length > 0) {
    const partnerAccountIds = new Set<string>([accountId]);
    for (const match of matches) {
      for (const participant of match.participants) {
        if (
          participant.accountId &&
          participant.accountId !== accountId &&
          participant.team === match.playerTeam
        ) {
          partnerAccountIds.add(participant.accountId);
        }
      }
    }
    if (partnerAccountIds.size >= 2) {
      synergies = await repository
        .listPairSynergies([...partnerAccountIds])
        .catch(() => []);
    }
  }

  const insights = computeProfileInsights({
    accountId,
    history,
    matches,
    synergies,
    startingRating,
    now,
  });

  const dashboard = computePersonalStatsDashboard({
    accountId,
    history,
    matches,
    startingRating,
    now,
  });

  return { insights, dashboard };
}
