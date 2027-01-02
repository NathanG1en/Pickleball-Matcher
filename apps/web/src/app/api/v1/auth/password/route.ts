import { getActionRepository, getPlayerAccountService } from "@/app/actions/action-context";
import {
  ApiHttpError,
  apiOk,
  issueMobileSessionToken,
  parseJsonBody,
  requireApiPlayer,
  serializeSelfAccount,
  withApiV1,
} from "@/app/api/v1/_lib/http";
import { updatePlayerPasswordSchema } from "@/lib/validation/group";

/**
 * Changes the signed-in player's password, or sets a first one. It signs out every other device
 * (#220), so this one gets a new session.
 */
export async function PUT(request: Request) {
  return withApiV1(async () => {
    const accountId = await requireApiPlayer(request);
    const input = updatePlayerPasswordSchema.parse(await parseJsonBody(request));
    await getPlayerAccountService().changePassword(accountId, input.currentPassword, input.newPassword);
    const account = await getActionRepository().getPlayerAccount(accountId);
    if (!account) throw new ApiHttpError(401, "unauthorized", "Sign in required.");
    return apiOk({ ...(await issueMobileSessionToken(accountId)), account: serializeSelfAccount(account) });
  });
}
