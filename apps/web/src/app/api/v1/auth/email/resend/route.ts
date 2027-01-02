import { getAccountRecovery } from "@/app/actions/action-context";
import { apiOk, requireApiPlayer, withApiV1 } from "@/app/api/v1/_lib/http";

/** Emails a fresh code to the signed-in player's recovery email. */
export async function POST(request: Request) {
  return withApiV1(async () => {
    const { email } = await getAccountRecovery().resendCode(await requireApiPlayer(request));
    return apiOk({ email });
  });
}
