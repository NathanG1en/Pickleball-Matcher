import type { DomainRepository } from "@/lib/domain/repositories";
import { toSynergyPercent } from "@/lib/synergy/display";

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
  repository: Pick<DomainRepository, "getBestPartner" | "getPlayerAccount">,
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
