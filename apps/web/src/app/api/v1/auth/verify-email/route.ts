import { getAccountRecovery } from "@/app/actions/action-context";
import { apiOk, authenticateApiRequest, parseJsonBody, withApiV1 } from "@/app/api/v1/_lib/http";
import { clientAddressFrom } from "@/lib/auth/login-throttle";
import { verifyEmailSchema } from "@/lib/validation/group";

/** Confirms a recovery email with its emailed code. Signed-out players must say which email. */
export async function POST(request: Request) {
  return withApiV1(async () => {
    const input = verifyEmailSchema.parse(await parseJsonBody(request));
    const signedInAs = input.email ? null : await authenticateApiRequest(request);
    const email = await getAccountRecovery().verifyEmail(input, signedInAs, clientAddressFrom(request.headers));
    return apiOk({ email });
  });
}
