import { changeTournament } from "@/app/api/v1/_lib/tournament-change";
import { updateTeamTournamentLineSchema } from "@/lib/validation/tournament";

/** Records a team line's scores and players. */
export async function PATCH(
  request: Request,
  context: { params: Promise<{ groupId: string; tournamentId: string; lineId: string }> },
) {
  return changeTournament(request, context.params, updateTeamTournamentLineSchema, (service, input) =>
    service.updateTeamLine(input));
}
