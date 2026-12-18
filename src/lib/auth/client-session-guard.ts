"use client";

const AUTH_PAGE_PREFIXES = [
  "/player-login",
  "/player-signup",
  "/forgot-password",
  "/reset-password",
  "/verify-email",
];

let redirectInFlight = false;

export function buildLoginRedirectUrl(pathname: string, search = ""): string {
  const next = `${pathname}${search}`;
  if (!next || next === "/" || AUTH_PAGE_PREFIXES.some((prefix) => pathname.startsWith(prefix))) {
    return "/player-login";
  }
  return `/player-login?next=${encodeURIComponent(next)}`;
}

/**
 * Checks the server for an active session and clears any stale/expired cookies.
 * If the user is signed out, performs a full navigation to `/player-login` and returns `true`.
 * Returns `false` if the user is still signed in (or if the network request fails).
 */
export async function checkSessionAndRedirectIfSignedOut(): Promise<boolean> {
  if (typeof window === "undefined" || redirectInFlight) return false;
  if (AUTH_PAGE_PREFIXES.some((prefix) => window.location.pathname.startsWith(prefix))) {
    return false;
  }

  try {
    const res = await fetch("/api/session/status", {
      method: "GET",
      cache: "no-store",
      credentials: "same-origin",
    });
    if (!res.ok) return false;
    const data = (await res.json()) as {
      signedIn?: boolean;
      hasOrganizerSession?: boolean;
    };

    if (!data.signedIn && !data.hasOrganizerSession) {
      redirectInFlight = true;
      window.location.replace(
        buildLoginRedirectUrl(window.location.pathname, window.location.search),
      );
      return true;
    }
    return false;
  } catch {
    return false;
  }
}
