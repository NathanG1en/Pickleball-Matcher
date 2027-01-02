import { getActionRepository, getTournamentService } from "@/app/actions/action-context";
import { apiOk, parseJsonBody, requireApiGroupAction, withApiV1 } from "@/app/api/v1/_lib/http";
import { createTeamTournamentSchema, createTournamentSchema } from "@/lib/validation/tournament";

type Context = { params: Promise<{ groupId: string }> };

export async function GET(request: Request, context: Context) {
  return withApiV1(async () => {
    const { groupId } = await context.params;
    await requireApiGroupAction(request, groupId, "view_session");
    const tournaments = await getActionRepository().listTournaments(groupId);
    return apiOk({ tournaments });
  });
}

/** Creates a bracket tournament, or a team one when `format` is `team_dual`. */
export async function POST(request: Request, context: Context) {
  return withApiV1(async () => {
    const { groupId } = await context.params;
    await requireApiGroupAction(request, groupId, "organize");
    const body = { ...((await parseJsonBody(request)) as Record<string, unknown> | null), groupId };
    const service = getTournamentService();
    const tournament =
      "format" in body && body.format === "team_dual"
        ? await service.createTeamTournament(createTeamTournamentSchema.parse(body))
        : await service.create(createTournamentSchema.parse(body));
    return apiOk({ tournament }, 201);
  });
}
