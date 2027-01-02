import { changeTournament } from "@/app/api/v1/_lib/tournament-change";
import { addTeamTournamentLineSchema } from "@/lib/validation/tournament";

/** Adds a line, such as a tiebreaker, to a team tournament. */
export async function POST(
  request: Request,
  context: { params: Promise<{ groupId: string; tournamentId: string }> },
) {
  return changeTournament(request, context.params, addTeamTournamentLineSchema, (service, input) =>
    service.addTeamLine(input));
}
