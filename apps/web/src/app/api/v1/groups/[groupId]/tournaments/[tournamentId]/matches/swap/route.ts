import { changeTournament } from "@/app/api/v1/_lib/tournament-change";
import { swapTournamentSlotsSchema } from "@/lib/validation/tournament";

/** Swaps two entrants between bracket slots. */
export async function POST(
  request: Request,
  context: { params: Promise<{ groupId: string; tournamentId: string }> },
) {
  return changeTournament(request, context.params, swapTournamentSlotsSchema, (service, input) =>
    service.swapSlots(input));
}
