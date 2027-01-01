import { getActionRepository } from "@/app/actions/action-context";
import {
  ApiHttpError,
  apiOk,
  requireApiGroupAction,
  withApiV1,
} from "@/app/api/v1/_lib/http";

export async function GET(
  request: Request,
  context: { params: Promise<{ groupId: string; sessionId: string }> },
) {
  return withApiV1(async () => {
    const { groupId, sessionId } = await context.params;
    await requireApiGroupAction(request, groupId, "view_session");
    const repository = getActionRepository();
    const session = await repository.getSession(sessionId);
    if (!session || session.groupId !== groupId) {
      throw new ApiHttpError(404, "not_found", "Session not found.");
    }

    const [players, attendance, startedRounds, sessionGames] = await Promise.all([
      repository.listPlayers(groupId, { includeInactive: true }),
      repository.listAttendance(sessionId),
      repository.listStartedRounds(sessionId),
      session.type === "open_play" ? repository.listSessionGames(sessionId) : Promise.resolve([]),
    ]);

    return apiOk({
      session,
      players,
      attendance,
      startedRounds,
      ...(session.type === "open_play" ? { games: sessionGames } : {}),
    });
  });
}
