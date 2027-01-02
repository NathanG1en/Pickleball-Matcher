import { changeTournament } from "@/app/api/v1/_lib/tournament-change";
import { updateTournamentMatchSchema } from "@/lib/validation/tournament";

/** Records a bracket match's winner and score, or clears them. */
export async function PATCH(
  request: Request,
  context: { params: Promise<{ groupId: string; tournamentId: string; matchId: string }> },
) {
  return changeTournament(request, context.params, updateTournamentMatchSchema, (service, input) =>
    service.recordMatch(input));
}
