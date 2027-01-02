import { getActionRepository } from "@/app/actions/action-context";
import { apiOk, requireApiPlayer, withApiV1 } from "@/app/api/v1/_lib/http";

/** Public groups, plus the player's own private ones, with the player's role in each. */
export async function GET(request: Request) {
  return withApiV1(async () => {
    const accountId = await requireApiPlayer(request);
    const query = new URL(request.url).searchParams.get("q")?.trim() ?? "";
    const groups = await getActionRepository().listPublicGroups(query, accountId);
    return apiOk({
      groups: groups.map((group) => ({
        id: group.id,
        name: group.name,
        playerCount: group.playerCount,
        role: group.isHost ? "host" : group.isOrganizer ? "organizer" : group.isMember ? "member" : null,
      })),
    });
  });
}
