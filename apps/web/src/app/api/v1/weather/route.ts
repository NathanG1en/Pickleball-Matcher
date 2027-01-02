import { apiOk, parseJsonBody, requireApiPlayer, withApiV1 } from "@/app/api/v1/_lib/http";
import { spendLookup } from "@/app/api/v1/_lib/lookup-limit";
import { forecastCourts, weatherRequestSchema } from "@/lib/polls/weather-requests";

/** Forecasts for up to 12 courts at their play times. A POST only to send the list. */
export async function POST(request: Request) {
  return withApiV1(async () => {
    const accountId = await requireApiPlayer(request);
    const { requests } = weatherRequestSchema.parse(await parseJsonBody(request));
    if (requests.length === 0) return apiOk({ forecasts: {} });
    await spendLookup(accountId, "weather");
    return apiOk({ forecasts: await forecastCourts(requests) });
  });
}
