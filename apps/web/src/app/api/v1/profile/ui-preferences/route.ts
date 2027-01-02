import { getPlayerAccountService } from "@/app/actions/action-context";
import { apiOk, parseJsonBody, requireApiPlayer, withApiV1 } from "@/app/api/v1/_lib/http";
import { uiPreferencesPatchSchema } from "@/lib/preferences/ui-preferences";

/** Changes the signed-in player's screen preferences, such as the first server marker. */
export async function PATCH(request: Request) {
  return withApiV1(async () => {
    const accountId = await requireApiPlayer(request);
    const patch = uiPreferencesPatchSchema.parse(await parseJsonBody(request));
    return apiOk({ uiPreferences: await getPlayerAccountService().updateUiPreferences(accountId, patch) });
  });
}
