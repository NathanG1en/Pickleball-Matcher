import { z } from "zod";

import {
  getLoginThrottle,
  getPlayerAccountService,
} from "@/app/actions/action-context";
import { clientAddressFrom, loginSubjectHash } from "@/lib/auth/login-throttle";
import {
  ApiHttpError,
  apiOk,
  issueMobileSessionToken,
  parseJsonBody,
  serializeSelfAccount,
  withApiV1,
} from "@/app/api/v1/_lib/http";

const loginSchema = z.object({
  identifier: z.string().trim().min(1, "Username or email is required."),
  password: z.string().min(1, "Password is required."),
});

export async function POST(request: Request) {
  return withApiV1(async () => {
    const body = loginSchema.parse(await parseJsonBody(request));
    const throttle = getLoginThrottle();
    const subjectHash = loginSubjectHash(body.identifier, clientAddressFrom(request.headers));

    const check = await throttle.record(subjectHash, "check");
    if (!check.allowed) {
      throw new ApiHttpError(
        429,
        "rate_limited",
        `Too many sign-in attempts. Try again in ${Math.max(1, Math.ceil(check.retryAfterSeconds / 60))} minutes.`,
      );
    }

    const account = await getPlayerAccountService().authenticate(body.identifier, body.password);
    if (!account) {
      await throttle.record(subjectHash, "failure");
      throw new ApiHttpError(401, "invalid_credentials", "Invalid username/email or password.");
    }

    await throttle.record(subjectHash, "success");
    const session = await issueMobileSessionToken(account.id);
    return apiOk({
      token: session.token,
      expiresAt: session.expiresAt,
      account: serializeSelfAccount(account),
    });
  });
}
