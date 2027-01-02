import { loadHomeCourtPolls, loadHomeGroups } from "@/app/(home)/load-home-data";
import { loadHomeHeroPrompt } from "@/app/(home)/load-home-hero-prompt";
import { defaultDependencies, getActionRepository } from "@/app/actions/action-context";
import { ApiHttpError, apiOk, requireApiPlayer, withApiV1 } from "@/app/api/v1/_lib/http";
import { getHomeHeroRellyPose } from "@/lib/home/hero-prompt";
import { hasOpenedRecapYear, hasSeenRecapYear } from "@/lib/preferences/ui-preferences";
import { canViewRecap, RECAP_YEAR } from "@/lib/recap/access";

/** Everything the PWA's home page shows a signed-in player, in the same order. */
export async function GET(request: Request) {
  return withApiV1(async () => {
    const accountId = await requireApiPlayer(request);
    const repository = getActionRepository();
    const account = await repository.getPlayerAccount(accountId);
    if (!account) throw new ApiHttpError(401, "unauthorized", "Sign in required.");

    const [groups, heroPrompt] = await Promise.all([
      loadHomeGroups(repository, accountId, {}),
      loadHomeHeroPrompt(repository, accountId, defaultDependencies.now()),
    ]);

    return apiOk({
      groups,
      courtPolls: await loadHomeCourtPolls(groups, accountId).catch(() => []),
      heroPrompt: {
        prefix: heroPrompt.prefix ?? null,
        text: heroPrompt.text,
        pose: getHomeHeroRellyPose(heroPrompt),
      },
      recap: canViewRecap(account.username)
        ? {
            year: RECAP_YEAR,
            seen: hasSeenRecapYear(account.uiPreferences, RECAP_YEAR),
            opened: hasOpenedRecapYear(account.uiPreferences, RECAP_YEAR),
          }
        : null,
    });
  });
}
