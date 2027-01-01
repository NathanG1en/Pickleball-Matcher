"use client";

import { useEffect, useSyncExternalStore } from "react";
import type { Coordinates } from "@/lib/polls/location";

const STORAGE_KEY = "pm_viewer_coords_v1";
const DENIED_KEY = "pm_viewer_coords_denied_v1";
const MAX_AGE_MS = 30 * 60 * 1000;

interface StoredCoords {
  latitude: number;
  longitude: number;
  savedAt: number;
}

let cachedSnapshot: Coordinates | null = null;
let initialized = false;
const listeners = new Set<() => void>();

function notifyListeners() {
  for (const listener of listeners) {
    listener();
  }
}

function readCachedCoords(): Coordinates | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredCoords>;
    if (
      typeof parsed.latitude === "number" &&
      typeof parsed.longitude === "number" &&
      typeof parsed.savedAt === "number" &&
      Date.now() - parsed.savedAt < MAX_AGE_MS
    ) {
      return { latitude: parsed.latitude, longitude: parsed.longitude };
    }
  } catch {
    // Ignore storage errors
  }
  return null;
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function getClientSnapshot(): Coordinates | null {
  if (!initialized && typeof window !== "undefined") {
    initialized = true;
    cachedSnapshot = readCachedCoords();
  }
  return cachedSnapshot;
}

function getServerSnapshot(): Coordinates | null {
  return null;
}

/**
 * Gently retrieves the viewer's approximate browser coordinates for $0 client-side
 * Haversine distances and location-biased autocomplete. Fails silently if denied or unavailable.
 */
export function useViewerLocation(): Coordinates | null {
  const coords = useSyncExternalStore(subscribe, getClientSnapshot, getServerSnapshot);

  useEffect(() => {
    if (coords) return;
    if (typeof window === "undefined" || !("geolocation" in navigator)) {
      return;
    }

    try {
      if (window.sessionStorage.getItem(DENIED_KEY) === "1") {
        return;
      }
    } catch {
      // Ignore storage errors
    }

    let cancelled = false;
    navigator.geolocation.getCurrentPosition(
      (position) => {
        if (cancelled) return;
        const next: Coordinates = {
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
        };
        cachedSnapshot = next;
        try {
          window.sessionStorage.setItem(
            STORAGE_KEY,
            JSON.stringify({ ...next, savedAt: Date.now() } satisfies StoredCoords),
          );
        } catch {
          // Ignore storage errors
        }
        notifyListeners();
      },
      (err) => {
        if (err.code === err.PERMISSION_DENIED) {
          try {
            window.sessionStorage.setItem(DENIED_KEY, "1");
          } catch {
            // Ignore storage errors
          }
        }
      },
      {
        enableHighAccuracy: false,
        timeout: 6000,
        maximumAge: MAX_AGE_MS,
      },
    );

    return () => {
      cancelled = true;
    };
  }, [coords]);

  return coords;
}
