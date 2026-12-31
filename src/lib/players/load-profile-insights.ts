import type { DomainRepository } from "@/lib/domain/repositories";
import type { PlayerSessionHistoryRecord } from "@/lib/domain/types";
import { computeProfileInsights, type ProfileInsights } from "@/lib/players/profile-insights";

/**
 * Loads the player's current-year completed matches and partner synergies (only when permitted)
 * and computes structured insights for the Profile tabs.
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
}): Promise<ProfileInsights> {
  const matches = includeMatches
    ? await repository.listPlayerRecapMatches(accountId, now.getUTCFullYear()).catch(() => [])
    : [];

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

  return computeProfileInsights({
    accountId,
    history,
    matches,
    synergies,
    startingRating,
    now,
  });
}
