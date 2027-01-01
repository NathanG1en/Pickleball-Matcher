import type { DomainRepository } from "@/lib/domain/repositories";
import {
  getFallbackHeroPrompt,
  selectHomeHeroPrompt,
  type HeroPrompt,
} from "@/lib/home/hero-prompt";

/**
 * Loads the signed-in player's recent history and current-year matches to pick
 * a personalized encouraging prompt for the home hero card.
 */
export async function loadHomeHeroPrompt(
  repo: Pick<DomainRepository, "listPlayerSessionHistory" | "listPlayerRecapMatches">,
  accountId: string,
  now: Date = new Date(),
): Promise<HeroPrompt> {
  try {
    const [history, matches] = await Promise.all([
      repo.listPlayerSessionHistory(accountId).catch(() => []),
      repo.listPlayerRecapMatches(accountId, now.getUTCFullYear()).catch(() => []),
    ]);
    return selectHomeHeroPrompt({ accountId, history, matches, now });
  } catch {
    return getFallbackHeroPrompt(accountId, now);
  }
}
