import { z } from "zod";

import { getActionRepository, getRosterService } from "@/app/actions/action-context";
import { apiOk, parseJsonBody, requireApiGroupAction, requireApiPlayer, withApiV1 } from "@/app/api/v1/_lib/http";
import { addGuestAccountToGroupSchema, createPlayerSchema, entityIdSchema } from "@/lib/validation/group";
import { serializeRoster } from "../../_roster";

type Context = { params: Promise<{ groupId: string }> };

const addPlayerSchema = z.union([
  z.object({ accountId: entityIdSchema }).strict(),
  addGuestAccountToGroupSchema.omit({ groupId: true }),
  createPlayerSchema
    .omit({ groupId: true, idempotencyKey: true })
    .extend({ gender: z.enum(["male", "female"]).nullish() }),
]);

export async function GET(request: Request, context: Context) {
  return withApiV1(async () => {
    const { groupId } = await context.params;
    const { access, accountId } = await requireApiGroupAction(request, groupId, "view_session");
    const isOrganizer = await access.isOrganizer();
    const [players, organizers] = await Promise.all([
      getActionRepository().listPlayers(groupId, { withGuestShareTokens: isOrganizer }),
      getActionRepository().listGroupOrganizers(groupId),
    ]);
    return apiOk({ players: serializeRoster(players, organizers, { accountId, isMember: true, isOrganizer }) });
  });
}

/** Adds an account, a guest profile from another group, or a new guest. */
export async function POST(request: Request, context: Context) {
  return withApiV1(async () => {
    const { groupId } = await context.params;
    const accountId = await requireApiPlayer(request);
    await requireApiGroupAction(request, groupId, "organize");
    const body = addPlayerSchema.parse(await parseJsonBody(request));
    const service = getRosterService();
    const player =
      "accountId" in body
        ? await service.addAccount(groupId, body.accountId)
        : "guestAccountId" in body
          ? await service.addGuestProfile(groupId, body.guestAccountId, { accountId, shareToken: body.shareToken })
          : await service.createGuest(groupId, body);
    const [serialized] = serializeRoster([player], [], { accountId, isMember: true, isOrganizer: true });
    return apiOk({ player: serialized }, 201);
  });
}
