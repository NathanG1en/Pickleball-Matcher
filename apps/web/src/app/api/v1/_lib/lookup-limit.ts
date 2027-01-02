import { getLoginThrottle } from "@/app/actions/action-context";
import { ApiHttpError } from "@/app/api/v1/_lib/http";
import { loginSubjectHash, PROXY_LIMITS } from "@/lib/auth/login-throttle";

/** Counts one outside lookup for the player, sharing the web's limits; throws 429 past them. */
export async function spendLookup(accountId: string, kind: "places" | "weather"): Promise<void> {
  const [subject, limit, message] =
    kind === "places"
      ? ["poll-places", PROXY_LIMITS.pollPlaces, "Too many location searches. Please wait a moment and try again."] as const
      : ["poll-weather", PROXY_LIMITS.pollWeather, "Too many weather lookups. Please wait a moment and try again."] as const;
  const result = await getLoginThrottle().record(loginSubjectHash(accountId, subject), "failure", new Date(), limit);
  if (!result.allowed) throw new ApiHttpError(429, "rate_limited", message);
}
