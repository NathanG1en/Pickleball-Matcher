import { z } from "zod";

import { getActionRepository, getRosterService } from "@/app/actions/action-context";
import { formatDupr, normalizeInitialRating } from "@/lib/domain/rating-display";
import {
  apiOk,
  parseJsonBody,
  requireApiGroupAction,
  withApiV1,
} from "@/app/api/v1/_lib/http";

const addPlayerSchema = z.object({
  name: z.string().trim().min(1, "Player name is required.").max(48),
  gender: z.enum(["male", "female"]).optional().nullable(),
  initialRating: z.number().optional(),
});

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
        accountId: p.accountId ?? null,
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
    await requireApiGroupAction(request, groupId, "organize");
    const body = addPlayerSchema.parse(await parseJsonBody(request));
    const initialRating =
      body.initialRating !== undefined ? normalizeInitialRating(body.initialRating) : 1000;

    const player = await getRosterService().createGuest(groupId, {
      name: body.name,
      gender: body.gender ?? null,
      initialRating,
    });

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
