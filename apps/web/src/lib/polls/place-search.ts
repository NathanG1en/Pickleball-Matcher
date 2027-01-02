import "server-only";

import type { PlaceSuggestion } from "@/lib/polls/location";

/** Court and address search through Photon (OpenStreetMap), for the web and mobile poll forms. */

const CACHE_TTL_MS = 5 * 60 * 1000;
const MAX_CACHE_ENTRIES = 150;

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

export interface PlaceQuery {
  readonly query: string;
  /** Results near here come first. */
  readonly near: { readonly latitude: number; readonly longitude: number } | null;
}

/** Reads `q`, `lat` and `lon`; an out-of-range position is ignored. */
export function parsePlaceQuery(searchParams: URLSearchParams): PlaceQuery {
  const coordinate = (name: string, limit: number): number | null => {
    const raw = searchParams.get(name);
    const value = raw === null ? NaN : Number(raw);
    return Number.isFinite(value) && Math.abs(value) <= limit ? value : null;
  };
  const latitude = coordinate("lat", 90);
  const longitude = coordinate("lon", 180);
  return {
    query: (searchParams.get("q") ?? "").trim(),
    near: latitude !== null && longitude !== null ? { latitude, longitude } : null,
  };
}

const cacheKeyOf = ({ query, near }: PlaceQuery): string =>
  `${query.toLowerCase()}|${near ? `${near.latitude.toFixed(2)},${near.longitude.toFixed(2)}` : "none"}`;

/** Results found in the last five minutes, which cost no lookup. */
export function cachedPlaces(search: PlaceQuery): readonly PlaceSuggestion[] | null {
  const cached = placesCache.get(cacheKeyOf(search));
  return cached && cached.expiresAt > Date.now() ? cached.suggestions : null;
}

/** Looks places up, answering null when the lookup service fails or is slow. */
export async function searchPlaces(search: PlaceQuery): Promise<readonly PlaceSuggestion[] | null> {
  const url = new URL("https://photon.komoot.io/api/");
  url.searchParams.set("q", search.query);
  url.searchParams.set("limit", "8");
  url.searchParams.set("lang", "en");
  if (search.near) {
    url.searchParams.set("lat", search.near.latitude.toFixed(4));
    url.searchParams.set("lon", search.near.longitude.toFixed(4));
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 4000);
  try {
    const response = await fetch(url.toString(), {
      signal: controller.signal,
      headers: {
        Accept: "application/json",
        "User-Agent": "Relly/1.0 (court-poll-autocomplete)",
      },
    });
    if (!response.ok) return null;
    const data = (await response.json()) as { features?: PhotonFeature[] };
    const suggestions = normalizePhotonFeatures(Array.isArray(data.features) ? data.features : []);

    if (placesCache.size >= MAX_CACHE_ENTRIES) {
      const oldestKey = placesCache.keys().next().value;
      if (oldestKey) placesCache.delete(oldestKey);
    }
    placesCache.set(cacheKeyOf(search), { suggestions, expiresAt: Date.now() + CACHE_TTL_MS });
    return suggestions;
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}
