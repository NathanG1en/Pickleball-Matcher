import { changeTournament } from "@/app/api/v1/_lib/tournament-change";
import { reshuffleDivisionSchema } from "@/lib/validation/tournament";

/** Draws a division's first-round matchups again. */
export async function POST(
  request: Request,
  context: { params: Promise<{ groupId: string; tournamentId: string; division: string }> },
) {
  return changeTournament(request, context.params, reshuffleDivisionSchema, (service, input) =>
    service.reshuffleDivision(input, input.division), { hasBody: false });
}
