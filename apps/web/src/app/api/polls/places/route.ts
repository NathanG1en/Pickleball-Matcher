import { NextResponse } from "next/server";
import { getActivePlayerAccountId, getLoginThrottle } from "@/app/actions/action-context";
import { loginSubjectHash, PROXY_LIMITS } from "@/lib/auth/login-throttle";
import { cachedPlaces, parsePlaceQuery, searchPlaces } from "@/lib/polls/place-search";

const PRIVATE_CACHE_HEADERS = { "Cache-Control": "private, max-age=300" };

export async function GET(request: Request) {
  const accountId = await getActivePlayerAccountId();
  if (!accountId) {
    return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  }

  const search = parsePlaceQuery(new URL(request.url).searchParams);
  if (search.query.length < 2) {
    return NextResponse.json({ suggestions: [] });
  }
  if (search.query.length > 120) {
    return NextResponse.json({ error: "Search query is too long." }, { status: 400 });
  }

  const cached = cachedPlaces(search);
  if (cached) return NextResponse.json({ suggestions: cached }, { headers: PRIVATE_CACHE_HEADERS });

  const limit = await getLoginThrottle().record(
    loginSubjectHash(accountId, "poll-places"),
    "failure",
    new Date(),
    PROXY_LIMITS.pollPlaces,
  );
  if (!limit.allowed) {
    return NextResponse.json(
      { error: "Too many location searches. Please wait a moment and try again." },
      { status: 429, headers: { "Retry-After": String(limit.retryAfterSeconds), "Cache-Control": "no-store" } },
    );
  }

  const suggestions = await searchPlaces(search);
  return suggestions
    ? NextResponse.json({ suggestions }, { headers: PRIVATE_CACHE_HEADERS })
    : NextResponse.json({ suggestions: [] });
}
