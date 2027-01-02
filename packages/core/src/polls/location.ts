export interface Coordinates {
  readonly latitude: number;
  readonly longitude: number;
}

export interface PlaceSuggestion {
  readonly id: string;
  readonly name: string;
  readonly address: string;
  readonly latitude: number;
  readonly longitude: number;
  readonly source: "saved" | "osm";
}

const EARTH_RADIUS_MILES = 3958.7613;

function toRadians(degrees: number): number {
  return (degrees * Math.PI) / 180;
}

/**
 * Computes straight-line distance in miles between two WGS84 coordinates using
 * the Haversine formula ($0 client-side calculation).
 */
export function haversineDistanceMiles(from: Coordinates, to: Coordinates): number {
  const dLat = toRadians(to.latitude - from.latitude);
  const dLon = toRadians(to.longitude - from.longitude);
  const lat1 = toRadians(from.latitude);
  const lat2 = toRadians(to.latitude);

  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return EARTH_RADIUS_MILES * c;
}

export function formatDistanceMiles(
  miles: number,
  style: "short" | "away" = "short",
): string {
  if (!Number.isFinite(miles) || miles < 0) return "";
  const formatted =
    miles < 0.1
      ? "0.1"
      : miles < 10
        ? miles.toFixed(1)
        : String(Math.round(miles));
  return style === "away" ? `${formatted} mi away` : `${formatted} mi`;
}

export function isApplePlatform(): boolean {
  const ua = (globalThis as { navigator?: { userAgent?: string } }).navigator?.userAgent ?? "";
  return /iPhone|iPad|iPod|Macintosh/i.test(ua) && !/Chrome|Android/i.test(ua);
}

/**
 * Builds an external turn-by-turn directions / map link for Google Maps or Apple Maps.
 */
export function buildExternalMapUrl(params: {
  courtName: string;
  address?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  mapUrl?: string | null;
  preferAppleMaps?: boolean;
}): string | null {
  const name = params.courtName.trim();
  const address = params.address?.trim() || "";
  const hasCoords =
    typeof params.latitude === "number" &&
    Number.isFinite(params.latitude) &&
    typeof params.longitude === "number" &&
    Number.isFinite(params.longitude);

  if (hasCoords) {
    const lat = params.latitude!;
    const lng = params.longitude!;
    if (params.preferAppleMaps) {
      const label = name ? `&q=${encodeURIComponent(name)}` : "";
      return `https://maps.apple.com/?daddr=${lat},${lng}${label}`;
    }
    return `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`;
  }

  if (params.mapUrl) {
    return params.mapUrl;
  }

  const query = [name, address].filter(Boolean).join(", ");
  if (!query) return null;

  if (params.preferAppleMaps) {
    return `https://maps.apple.com/?daddr=${encodeURIComponent(query)}`;
  }
  return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(query)}`;
}
