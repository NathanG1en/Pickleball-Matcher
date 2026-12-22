import type { GroupRepository, IdentityRepository, RatingRepository, RecapQueries } from "@/lib/domain/repositories";
import type { PlayerAccountRecord } from "@/lib/domain/types";
import { toSynergyPercent } from "@/lib/synergy/display";
import { buildPlayerRecap, type PlayerRecapData } from "./recap-engine";

export interface RecapChemistryPartner {
  readonly name: string;
  readonly username: string;
  readonly avatarColor: string | null;
  readonly avatarIcon: string | null;
  readonly synergyPercent: number;
  readonly matchesPlayed: number;
}

/**
 * The partner with the highest chemistry, using the same ranking as the
 * profile's Chemistry Spotlight (`getBestPartner`).
 */
export async function loadRecapChemistryPartner(
  repository: Pick<RatingRepository, "getBestPartner"> & Pick<IdentityRepository, "getPlayerAccount">,
  accountId: string,
): Promise<RecapChemistryPartner | null> {
  const best = await repository.getBestPartner(accountId);
  if (!best) return null;
  const partner = await repository.getPlayerAccount(best.partnerAccountId);
  return {
    name: partner?.name ?? best.username,
    username: best.username,
    avatarColor: partner?.avatarColor ?? null,
    avatarIcon: partner?.avatarIcon ?? null,
    synergyPercent: toSynergyPercent(best.synergyScore),
    matchesPlayed: best.matchesPlayed,
  };
}

export async function loadPlayerRecap(
  repository: Pick<RatingRepository, "getBestPartner"> & Pick<IdentityRepository, "getPlayerAccount">
    & RecapQueries & Pick<GroupRepository, "listPlayers">,
  account: Pick<PlayerAccountRecord, "id" | "name">,
  year: number,
): Promise<PlayerRecapData> {
  const [matches, chemistryPartner] = await Promise.all([
    repository.listPlayerRecapMatches(account.id, year),
    loadRecapChemistryPartner(repository, account.id),
  ]);

  const groupCounts = new Map<string, number>();
  for (const match of matches) {
    groupCounts.set(match.groupId, (groupCounts.get(match.groupId) ?? 0) + 1);
  }
  let topGroupId: string | null = null;
  let topGroupMatches = 0;
  for (const [groupId, count] of groupCounts) {
    if (count > topGroupMatches) {
      topGroupId = groupId;
      topGroupMatches = count;
    }
  }

  let groupMatches: readonly import("@/lib/domain/types").GroupRecapMatch[] = [];
  let groupMemberCount = 0;
  if (topGroupId && topGroupMatches >= 5) {
    const [loadedGroupMatches, groupPlayers] = await Promise.all([
      repository.listGroupRecapMatches(topGroupId, year),
      repository.listPlayers(topGroupId),
    ]);
    groupMatches = loadedGroupMatches;
    groupMemberCount = groupPlayers.length;
  }

  return buildPlayerRecap({
    year,
    playerName: account.name,
    accountId: account.id,
    matches,
    chemistryPartner,
    groupMatches,
    groupMemberCount,
  });
}
