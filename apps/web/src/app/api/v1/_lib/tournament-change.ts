import "server-only";

import type { NextResponse } from "next/server";
import type { z } from "zod";

import { getTournamentService } from "@/app/actions/action-context";
import { apiOk, parseJsonBody, requireApiGroupAction, withApiV1 } from "@/app/api/v1/_lib/http";
import type { TournamentService } from "@/lib/domain/tournament-service";
import type { TournamentRecord } from "@/lib/domain/types";

/**
 * One organizer change to a tournament, as each action in `app/actions/tournaments.ts` makes it:
 * check the organizer, parse, call the service and return the updated tournament. Path values
 * win over the same field in the body.
 */
export function changeTournament<Schema extends z.ZodType>(
  request: Request,
  params: Promise<{ groupId: string; tournamentId: string } & Record<string, string>>,
  schema: Schema,
  change: (service: TournamentService, input: z.output<Schema>) => Promise<TournamentRecord>,
  { hasBody = true }: { readonly hasBody?: boolean } = {},
): Promise<NextResponse> {
  return withApiV1(async () => {
    const path = await params;
    await requireApiGroupAction(request, path.groupId, "organize");
    const body = hasBody ? ((await parseJsonBody(request)) as Record<string, unknown> | null) : null;
    const input = schema.parse({ ...body, ...path });
    return apiOk({ tournament: await change(getTournamentService(), input) });
  });
}
