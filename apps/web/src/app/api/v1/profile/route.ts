import { z } from "zod";

import { getActionRepository, getPlayerAccountService } from "@/app/actions/action-context";
import {
  ApiHttpError,
  apiOk,
  parseJsonBody,
  requireApiPlayer,
  serializeSelfAccount,
  withApiV1,
} from "@/app/api/v1/_lib/http";

const updateProfileSchema = z.object({
  name: z.string().trim().min(1).max(48).optional(),
  gender: z.enum(["male", "female"]).optional(),
  avatarColor: z.string().trim().max(32).nullable().optional(),
  avatarIcon: z.string().trim().max(32).nullable().optional(),
  isPublic: z.boolean().optional(),
});

export async function GET(request: Request) {
  return withApiV1(async () => {
    const accountId = await requireApiPlayer(request);
    const account = await getActionRepository().getPlayerAccount(accountId);
    if (!account) throw new ApiHttpError(401, "unauthorized", "Sign in required.");
    return apiOk({ account: serializeSelfAccount(account) });
  });
}

export async function PATCH(request: Request) {
  return withApiV1(async () => {
    const accountId = await requireApiPlayer(request);
    const body = updateProfileSchema.parse(await parseJsonBody(request));
    const service = getPlayerAccountService();

    if (body.name !== undefined || body.gender !== undefined) {
      await service.updateProfile(accountId, { name: body.name, gender: body.gender });
    }
    if (body.avatarColor !== undefined || body.avatarIcon !== undefined) {
      await service.updateAvatar(
        accountId,
        body.avatarColor ?? null,
        body.avatarIcon ?? null,
      );
    }
    if (body.isPublic !== undefined) {
      await service.updatePrivacy(accountId, body.isPublic, undefined);
    }

    const updated = await getActionRepository().getPlayerAccount(accountId);
    if (!updated) throw new ApiHttpError(404, "not_found", "Account not found.");
    return apiOk({ account: serializeSelfAccount(updated) });
  });
}
