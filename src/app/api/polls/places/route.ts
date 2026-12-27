import { NextResponse } from "next/server";
import { getActivePlayerAccountId, getLoginThrottle } from "@/app/actions/action-context";
import { loginSubjectHash, PROXY_LIMITS } from "@/lib/auth/login-throttle";
import type { PlaceSuggestion } from "@/lib/polls/location";

const CACHE_TTL_MS = 5 * 60 * 1000;
const MAX_CACHE_ENTRIES = 150;
const PRIVATE_CACHE_HEADERS = { "Cache-Control": "private, max-age=300" };

interface CacheEntry {
  readonly suggestions: readonly PlaceSuggestion[];
  readonly expiresAt: number;
}

const placesCache = new Map<string, CacheEntry>();

interface PhotonFeature {
  readonly geometry?: {
    readonly coordinates?: readonly [number, number];
  };
  readonly properties?: {
    readonly osm_id?: number;
    readonly osm_type?: string;
    readonly name?: string;
    readonly housenumber?: string;
    readonly street?: string;
    readonly city?: string;
    readonly town?: string;
    readonly village?: string;
    readonly locality?: string;
    readonly county?: string;
    readonly state?: string;
    readonly countrycode?: string;
  };
}

function formatPhotonAddress(props: NonNullable<PhotonFeature["properties"]>): string {
  const streetLine = [props.housenumber, props.street].filter(Boolean).join(" ").trim();
  const city = props.city || props.town || props.village || props.locality || props.county || "";
  const state = props.state || "";

  const parts: string[] = [];
  if (streetLine) parts.push(streetLine);
  if (city) parts.push(city);
  if (state && !streetLine) {
    parts.push(state);
  } else if (state && city && parts.length < 3) {
    // Keep concise "800 E Main St, Durham" when street + city exist, or add state if short
    if (state.length <= 3) parts.push(state);
  }
  return parts.join(", ");
}

function normalizePhotonFeatures(features: readonly PhotonFeature[]): PlaceSuggestion[] {
  const seen = new Set<string>();
  const seenOsm = new Set<string>();
  const results: PlaceSuggestion[] = [];

  for (const feature of features) {
    const coords = feature.geometry?.coordinates;
    const props = feature.properties;
    if (!coords || coords.length < 2 || !props) continue;

    const longitude = Number(coords[0]);
    const latitude = Number(coords[1]);
    if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) continue;

    const streetLine = [props.housenumber, props.street].filter(Boolean).join(" ").trim();
    const name = (props.name || streetLine || props.city || "").trim();
    if (!name) continue;

    if (props.osm_id !== undefined && props.osm_id !== null) {
      const osmKey = `${props.osm_type ?? "n"}_${props.osm_id}`;
      if (seenOsm.has(osmKey)) continue;
      seenOsm.add(osmKey);
    }

    const address = formatPhotonAddress(props);
    const dedupeKey = `${name.toLowerCase()}|${address.toLowerCase()}`;
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);

    results.push({
      id: `osm_${props.osm_type ?? "n"}_${props.osm_id ?? "x"}_${results.length}_${latitude.toFixed(4)}_${longitude.toFixed(4)}`,
      name,
      address: address && address.toLowerCase() !== name.toLowerCase() ? address : [props.city || props.town || props.county, props.state].filter(Boolean).join(", "),
      latitude,
      longitude,
      source: "osm",
    });

    if (results.length >= 6) break;
  }

  return results;
}

export async function GET(request: Request) {
  const accountId = await getActivePlayerAccountId();
  if (!accountId) {
    return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const query = (searchParams.get("q") ?? "").trim();
  if (query.length < 2) {
    return NextResponse.json({ suggestions: [] });
  }
  if (query.length > 120) {
    return NextResponse.json({ error: "Search query is too long." }, { status: 400 });
  }

  const latParam = searchParams.get("lat");
  const lonParam = searchParams.get("lon");
  const lat = latParam !== null ? Number(latParam) : NaN;
  const lon = lonParam !== null ? Number(lonParam) : NaN;
  const hasBias =
    Number.isFinite(lat) &&
    Number.isFinite(lon) &&
    lat >= -90 &&
    lat <= 90 &&
    lon >= -180 &&
    lon <= 180;

  const nowMs = Date.now();
  const cacheKey = `${query.toLowerCase()}|${hasBias ? `${lat.toFixed(2)},${lon.toFixed(2)}` : "none"}`;
  const cached = placesCache.get(cacheKey);
  if (cached && cached.expiresAt > nowMs) {
    return NextResponse.json({ suggestions: cached.suggestions }, { headers: PRIVATE_CACHE_HEADERS });
  }

  const limit = await getLoginThrottle().record(
    loginSubjectHash(accountId, "poll-places"),
    "failure",
    new Date(nowMs),
    PROXY_LIMITS.pollPlaces,
  );
  if (!limit.allowed) {
    return NextResponse.json(
      { error: "Too many location searches. Please wait a moment and try again." },
      { status: 429, headers: { "Retry-After": String(limit.retryAfterSeconds), "Cache-Control": "no-store" } },
    );
  }

  const url = new URL("https://photon.komoot.io/api/");
  url.searchParams.set("q", query);
  url.searchParams.set("limit", "8");
  url.searchParams.set("lang", "en");
  if (hasBias) {
    url.searchParams.set("lat", lat.toFixed(4));
    url.searchParams.set("lon", lon.toFixed(4));
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 4000);

  try {
    const response = await fetch(url.toString(), {
      signal: controller.signal,
      headers: {
        Accept: "application/json",
        "User-Agent": "PickleballMatchmaker/1.0 (court-poll-autocomplete)",
      },
    });
    if (!response.ok) {
      return NextResponse.json({ suggestions: [] });
    }
    const data = (await response.json()) as { features?: PhotonFeature[] };
    const suggestions = normalizePhotonFeatures(Array.isArray(data.features) ? data.features : []);

    if (placesCache.size >= MAX_CACHE_ENTRIES) {
      const oldestKey = placesCache.keys().next().value;
      if (oldestKey) placesCache.delete(oldestKey);
    }
    placesCache.set(cacheKey, {
      suggestions,
      expiresAt: nowMs + CACHE_TTL_MS,
    });

    return NextResponse.json({ suggestions }, { headers: PRIVATE_CACHE_HEADERS });
  } catch {
    return NextResponse.json({ suggestions: [] });
  } finally {
    clearTimeout(timeout);
  }
}
