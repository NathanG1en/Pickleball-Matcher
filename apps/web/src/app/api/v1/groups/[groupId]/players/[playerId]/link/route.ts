import { z } from "zod";

import { getRosterService } from "@/app/actions/action-context";
import { apiOk, parseJsonBody, requireApiGroupAction, requireApiPlayer, withApiV1 } from "@/app/api/v1/_lib/http";
import { linkGuestPlayerSchema, linkGuestToGuestAccountSchema } from "@/lib/validation/group";

const bodySchema = z.union([
  linkGuestPlayerSchema.pick({ targetAccountId: true }).strict(),
  linkGuestToGuestAccountSchema.pick({ targetGuestAccountId: true, startingRatingSource: true }).strict(),
]);

/** Links a guest on the roster to a player account, or joins it with another guest profile. */
export async function POST(request: Request, context: { params: Promise<{ groupId: string; playerId: string }> }) {
  return withApiV1(async () => {
    const { groupId, playerId } = await context.params;
    const accountId = await requireApiPlayer(request);
    const { access } = await requireApiGroupAction(request, groupId, "organize");
    const body = bodySchema.parse(await parseJsonBody(request));
    const player =
      "targetAccountId" in body
        ? await getRosterService().linkGuestToAccount(access, playerId, body.targetAccountId)
        : (await getRosterService().linkGuestProfiles(groupId, playerId, body.targetGuestAccountId, accountId, body.startingRatingSource)).player;
    return apiOk({ playerId: player.id });
  });
}
