import { getAccountRecovery } from "@/app/actions/action-context";
import { apiOk, parseJsonBody, withApiV1 } from "@/app/api/v1/_lib/http";
import { RESET_REQUESTED_MESSAGE } from "@/lib/auth/account-recovery";
import { clientAddressFrom } from "@/lib/auth/login-throttle";
import { requestPasswordResetSchema } from "@/lib/validation/group";

/** Emails a password reset code. The answer is the same whether or not the account exists. */
export async function POST(request: Request) {
  return withApiV1(async () => {
    const { identifier } = requestPasswordResetSchema.parse(await parseJsonBody(request));
    await getAccountRecovery().requestReset(identifier, clientAddressFrom(request.headers));
    return apiOk({ message: RESET_REQUESTED_MESSAGE });
  });
}
