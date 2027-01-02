import { z } from "zod";

import { getActionRepository, getTournamentService } from "@/app/actions/action-context";
import { ApiHttpError, apiOk, requireApiGroupAction, withApiV1 } from "@/app/api/v1/_lib/http";
import { changeTournament } from "@/app/api/v1/_lib/tournament-change";
import { can } from "@/lib/auth/group-access";
import { updateTournamentNameSchema, updateTournamentStatusSchema } from "@/lib/validation/tournament";

type Context = { params: Promise<{ groupId: string; tournamentId: string }> };

export async function GET(request: Request, context: Context) {
  return withApiV1(async () => {
    const { groupId, tournamentId } = await context.params;
    const { access } = await requireApiGroupAction(request, groupId, "view_tournament");
    const repository = getActionRepository();
    const [tournament, players, organize] = await Promise.all([
      repository.getTournament(tournamentId),
      repository.listPlayers(groupId, { includeInactive: true }),
      can(access, "organize"),
    ]);
    if (!tournament || tournament.groupId !== groupId) {
      throw new ApiHttpError(404, "not_found", "Tournament not found");
    }
    return apiOk({
      tournament,
      // Team lines hold player ids, so the app needs their names and nothing else.
      players: players.map(({ id, name }) => ({ id, name })),
      permissions: { canOrganize: organize.allowed },
    });
  });
}

/** Renames the tournament or changes its status. */
export async function PATCH(request: Request, context: Context) {
  return changeTournament(
    request,
    context.params,
    z.union([updateTournamentStatusSchema, updateTournamentNameSchema]),
    (service, input) =>
      "status" in input ? service.setStatus(input, input.status) : service.rename(input, input.name),
  );
}

export async function DELETE(request: Request, context: Context) {
  return withApiV1(async () => {
    const ref = await context.params;
    await requireApiGroupAction(request, ref.groupId, "organize");
    await getTournamentService().delete(ref);
    return apiOk({ deleted: true as const });
  });
}
