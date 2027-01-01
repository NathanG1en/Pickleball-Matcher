import { getActionRepository } from "@/app/actions/action-context";
import { formatDupr } from "@/lib/domain/rating-display";
import { apiOk, requireApiPlayer, withApiV1 } from "@/app/api/v1/_lib/http";

export async function GET(request: Request) {
  return withApiV1(async () => {
    await requireApiPlayer(request);
    const url = new URL(request.url);
    const search = url.searchParams.get("q")?.trim() ?? "";
    const accounts = await getActionRepository().listPlayerAccounts(search, 30);
    const players = accounts
      .filter((a) => a.isPublic !== false)
      .map((a) => {
        const rating = a.rating ?? a.initialRating;
        return {
          id: a.id,
          username: a.username,
          name: a.name,
          dupr: formatDupr(rating),
          ratedGamesPlayed: a.ratedGamesPlayed ?? 0,
          avatarColor: a.avatarColor ?? null,
          avatarIcon: a.avatarIcon ?? null,
        };
      });
    return apiOk({ players });
  });
}
