import { getAccountRecovery } from "@/app/actions/action-context";
import { apiOk, parseJsonBody, requireApiPlayer, withApiV1 } from "@/app/api/v1/_lib/http";
import { updatePlayerEmailSchema } from "@/lib/validation/group";

/** Adds or changes the signed-in player's recovery email and emails it a code. */
export async function PUT(request: Request) {
  return withApiV1(async () => {
    const accountId = await requireApiPlayer(request);
    const input = updatePlayerEmailSchema.parse(await parseJsonBody(request));
    const { email } = await getAccountRecovery().changeEmail(accountId, input.email);
    return apiOk({ email });
  });
}
