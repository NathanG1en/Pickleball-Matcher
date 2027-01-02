import { ApiHttpError, apiOk, requireApiPlayer, withApiV1 } from "@/app/api/v1/_lib/http";
import { spendLookup } from "@/app/api/v1/_lib/lookup-limit";
import { cachedPlaces, parsePlaceQuery, searchPlaces } from "@/lib/polls/place-search";

/** Courts, parks and addresses matching `q`, nearest to `lat` and `lon` first. */
export async function GET(request: Request) {
  return withApiV1(async () => {
    const accountId = await requireApiPlayer(request);
    const search = parsePlaceQuery(new URL(request.url).searchParams);
    if (search.query.length < 2) return apiOk({ suggestions: [] });
    if (search.query.length > 120) throw new ApiHttpError(422, "invalid", "Search query is too long.");
    const cached = cachedPlaces(search);
    if (cached) return apiOk({ suggestions: cached });
    await spendLookup(accountId, "places");
    return apiOk({ suggestions: (await searchPlaces(search)) ?? [] });
  });
}
