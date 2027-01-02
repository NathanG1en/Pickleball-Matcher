import { z } from "zod";

import { getActionRepository, getRosterService } from "@/app/actions/action-context";
import { formatDupr, normalizeInitialRating } from "@/lib/domain/rating-display";
import {
  ApiHttpError,
  apiOk,
  parseJsonBody,
  requireApiGroupAction,
  withApiV1,
} from "@/app/api/v1/_lib/http";

const addPlayerSchema = z.union([
  z.object({
    accountId: z.string().min(1),
  }),
  z.object({
    guestAccountId: z.string().min(1),
  }),
  z.object({
    name: z.string().trim().min(1, "Player name is required.").max(48),
    gender: z.enum(["male", "female"]).optional().nullable(),
    initialRating: z.number().optional(),
  }),
]);

export async function GET(
  request: Request,
  context: { params: Promise<{ groupId: string }> },
) {
  return withApiV1(async () => {
    const { groupId } = await context.params;
    await requireApiGroupAction(request, groupId, "view_session");
    const players = await getActionRepository().listPlayers(groupId);
    return apiOk({
      players: players.map((p) => ({
        id: p.id,
        name: p.name,
        username: p.username ?? null,
        gender: p.gender ?? null,
        accountId: p.accountId ?? null,
        guestShareToken: p.guestShareToken ?? null,
        rating: p.rating,
        dupr: formatDupr(p.rating),
        ratedGamesPlayed: p.ratedGamesPlayed,
        avatarColor: p.avatarColor ?? null,
        avatarIcon: p.avatarIcon ?? null,
        pinned: p.pinned ?? false,
      })),
    });
  });
}

export async function POST(
  request: Request,
  context: { params: Promise<{ groupId: string }> },
) {
  return withApiV1(async () => {
    const { groupId } = await context.params;
    const { accountId } = await requireApiGroupAction(request, groupId, "organize");
    const body = addPlayerSchema.parse(await parseJsonBody(request));

    const player =
      "accountId" in body
        ? await getRosterService().addAccount(groupId, body.accountId)
        : "guestAccountId" in body
          ? await getRosterService().addGuestProfile(groupId, body.guestAccountId, { accountId })
          : await getRosterService().createGuest(groupId, {
              name: body.name,
              gender: body.gender ?? null,
              initialRating:
                body.initialRating !== undefined
                  ? normalizeInitialRating(body.initialRating)
                  : 1000,
            });

    if (!player) throw new ApiHttpError(400, "invalid", "Unable to add player.");

    return apiOk(
      {
        player: {
          id: player.id,
          name: player.name,
          accountId: player.accountId ?? null,
          rating: player.rating,
          dupr: formatDupr(player.rating),
          ratedGamesPlayed: player.ratedGamesPlayed,
        },
      },
      201,
    );
  });
}
