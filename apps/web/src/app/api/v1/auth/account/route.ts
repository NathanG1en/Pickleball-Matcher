import { getPlayerAccountService } from "@/app/actions/action-context";
import { apiOk, requireApiPlayer, withApiV1 } from "@/app/api/v1/_lib/http";

/** Permanently deletes the signed-in player's account (Apple Guideline 5.1.1(v) & Google Play). */
export async function DELETE(request: Request) {
  return withApiV1(async () => {
    const accountId = await requireApiPlayer(request);
    await getPlayerAccountService().deleteAccount(accountId);
    return apiOk({ deleted: true });
  });
}
