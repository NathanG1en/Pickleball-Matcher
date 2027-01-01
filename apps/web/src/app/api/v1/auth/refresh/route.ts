import { getActionRepository } from "@/app/actions/action-context";
import {
  ApiHttpError,
  apiOk,
  issueMobileSessionToken,
  requireApiPlayer,
  serializeSelfAccount,
  withApiV1,
} from "@/app/api/v1/_lib/http";

export async function POST(request: Request) {
  return withApiV1(async () => {
    const accountId = await requireApiPlayer(request);
    const account = await getActionRepository().getPlayerAccount(accountId);
    if (!account) {
      throw new ApiHttpError(401, "unauthorized", "Sign in required.");
    }
    const session = await issueMobileSessionToken(account.id);
    return apiOk({
      token: session.token,
      expiresAt: session.expiresAt,
      account: serializeSelfAccount(account),
    });
  });
}
