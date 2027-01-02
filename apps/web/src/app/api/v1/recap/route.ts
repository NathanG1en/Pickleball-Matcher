import { z } from "zod";

import { getActionRepository, getPlayerAccountService } from "@/app/actions/action-context";
import {
  ApiHttpError,
  apiOk,
  parseJsonBody,
  requireApiPlayer,
  withApiV1,
} from "@/app/api/v1/_lib/http";
import { canViewRecap, RECAP_YEAR } from "@/lib/recap/access";
import { loadPlayerRecap } from "@/lib/recap/recap-data";

/** `seen` when the home invitation is closed, `opened` when the recap itself is opened. */
const recapStatusSchema = z.object({ status: z.enum(["seen", "opened"]) });

/** A player can only ever load their own recap, as on the PWA's `/recap`. */
async function requireRecapAccount(request: Request) {
  const accountId = await requireApiPlayer(request);
  const account = await getActionRepository().getPlayerAccount(accountId);
  if (!account || !canViewRecap(account.username)) {
    throw new ApiHttpError(404, "not_found", "Recap not found.");
  }
  return account;
}

export async function GET(request: Request) {
  return withApiV1(async () => {
    const account = await requireRecapAccount(request);
    return apiOk({ recap: await loadPlayerRecap(getActionRepository(), account, RECAP_YEAR) });
  });
}

export async function POST(request: Request) {
  return withApiV1(async () => {
    const account = await requireRecapAccount(request);
    const { status } = recapStatusSchema.parse(await parseJsonBody(request));
    await getPlayerAccountService().updateUiPreferences(
      account.id,
      status === "opened"
        ? { markRecapYearOpened: RECAP_YEAR }
        : { markRecapYearSeen: RECAP_YEAR },
    );
    return apiOk({ year: RECAP_YEAR, status });
  });
}
