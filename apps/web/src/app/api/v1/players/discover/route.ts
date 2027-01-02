import { getActionRepository } from "@/app/actions/action-context";
import { apiOk, requireApiPlayer, withApiV1 } from "@/app/api/v1/_lib/http";
import { formatDupr } from "@/lib/domain/rating-display";
import { toFindPlayerSummaries } from "@/lib/players/find-player-summary";

export async function GET(request: Request) {
  return withApiV1(async () => {
    const accountId = await requireApiPlayer(request);
    const url = new URL(request.url);
    const search = url.searchParams.get("q")?.trim() ?? "";

    const repository = getActionRepository();
    const [accounts, viewerGroups] = await Promise.all([
      repository.listPlayerAccounts(search, 150),
      repository.listAccountGroups(accountId),
    ]);
    const rosters = await Promise.all(
      viewerGroups.map((group) => repository.listPlayers(group.id)),
    );
    const groupMateIds = new Set(
      rosters.flat().flatMap((player) => (player.accountId ? [player.accountId] : [])),
    );

    const summaries = toFindPlayerSummaries(accounts, accountId, groupMateIds);
    const players = summaries.map((s) => ({
      id: s.id,
      username: s.username,
      name: s.name,
      gender: s.gender,
      dupr: s.rating !== null ? formatDupr(s.rating) : null,
      ratingBand: s.ratingBand,
    }));

    return apiOk({ players });
  });
}
