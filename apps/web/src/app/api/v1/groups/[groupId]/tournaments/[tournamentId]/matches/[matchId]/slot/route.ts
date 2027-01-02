import { changeTournament } from "@/app/api/v1/_lib/tournament-change";
import { editParticipantSlotSchema } from "@/lib/validation/tournament";

/** Puts a different entrant in one side of a bracket match. */
export async function PATCH(
  request: Request,
  context: { params: Promise<{ groupId: string; tournamentId: string; matchId: string }> },
) {
  return changeTournament(request, context.params, editParticipantSlotSchema, (service, input) =>
    service.editSlot(input));
}
