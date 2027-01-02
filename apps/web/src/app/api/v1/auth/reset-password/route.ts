import { getAccountRecovery, getActionRepository } from "@/app/actions/action-context";
import {
  apiOk,
  authenticateApiRequest,
  issueMobileSessionToken,
  parseJsonBody,
  serializeSelfAccount,
  withApiV1,
} from "@/app/api/v1/_lib/http";
import { clientAddressFrom } from "@/lib/auth/login-throttle";
import { resetPasswordSchema } from "@/lib/validation/group";

/**
 * Sets a new password from an emailed code or a reset link. It signs out every device, so one
 * already signed in to this account gets a new session; anyone else signs in themselves.
 */
export async function POST(request: Request) {
  return withApiV1(async () => {
    const input = resetPasswordSchema.parse(await parseJsonBody(request));
    const signedInAs = await authenticateApiRequest(request);
    const accountId = await getAccountRecovery().resetPassword(input, signedInAs, clientAddressFrom(request.headers));
    const account = signedInAs === accountId ? await getActionRepository().getPlayerAccount(accountId) : null;
    return apiOk({
      session: account
        ? { ...(await issueMobileSessionToken(accountId)), account: serializeSelfAccount(account) }
        : null,
    });
  });
}
