import "server-only";

import { SignJWT, jwtVerify } from "jose";
import { NextRequest, type NextResponse } from "next/server";
import { playerSessionCookieOptions } from "@/lib/auth/player-session";

/**
 * Proof that this browser just came back from Google (#320). A Neon Auth session alone doesn't
 * show how it was started, so /auth/google/complete never reads one. Instead, src/proxy.ts swaps
 * Google's one-time verifier for a new session and hands the player's identity over in this
 * signed cookie.
 */
export const GOOGLE_RETURN_COOKIE = "google_return";
export const GOOGLE_RETURN_PATH = "/auth/google/complete";
const VERIFIER_PARAM = "neon_auth_session_verifier";
const NEON_COOKIE_PREFIX = "__Secure-neon-auth.";
const SESSION_COOKIE = `${NEON_COOKIE_PREFIX}session_token`;
/** Set when Google sign-in starts here. Neon Auth's library also accepts the misspelled name. */
const CHALLENGE_COOKIES = new Set([`${NEON_COOKIE_PREFIX}session_challenge`, `${NEON_COOKIE_PREFIX}session_challange`]);
const ISSUER = "pickleball-matchmaker";
const AUDIENCE = "pickleball-google-return";
/** The browser follows the redirect right away. */
const TTL_SECONDS = 2 * 60;

export interface GoogleIdentity {
  readonly email: string;
  readonly name: string | null;
  readonly emailVerified: boolean;
}

export const googleReturnCookieOptions = { ...playerSessionCookieOptions, path: GOOGLE_RETURN_PATH, maxAge: TTL_SECONDS };

export const hasVerifier = (request: NextRequest): boolean => request.nextUrl.searchParams.has(VERIFIER_PARAM);

/**
 * The same request without any Neon session it brought along. Neon Auth answers a made-up verifier
 * with the session already in the cookies, so only a request with none proves the new one is Google's.
 */
export function withoutNeonSession(request: NextRequest): NextRequest {
  const headers = new Headers(request.headers);
  const kept = (request.headers.get("cookie") ?? "").split(";").map((pair) => pair.trim()).filter((pair) => {
    const name = pair.split("=")[0]!.trim();
    return pair !== "" && (!name.startsWith(NEON_COOKIE_PREFIX) || CHALLENGE_COOKIES.has(name));
  });
  if (kept.length > 0) headers.set("cookie", kept.join("; "));
  else headers.delete("cookie");
  return new NextRequest(request.url, { headers });
}

/** Asks Neon Auth who the session it just created belongs to, or null if it created none. */
export async function readNewSession(response: NextResponse, neonBaseUrl: string): Promise<GoogleIdentity | null> {
  const cookie = response.headers.getSetCookie()
    .map((header) => header.split(";")[0]!.trim())
    .find((pair) => pair.startsWith(`${SESSION_COOKIE}=`) && pair.length > SESSION_COOKIE.length + 1);
  if (!cookie) return null;
  const answer = await fetch(`${neonBaseUrl.trim().replace(/\/$/, "")}/get-session?disableCookieCache=true`, {
    headers: { cookie }, cache: "no-store",
  });
  if (!answer.ok) return null;
  const user = ((await answer.json()) as { user?: { email?: unknown; name?: unknown; emailVerified?: unknown } } | null)?.user;
  if (typeof user?.email !== "string" || !user.email.includes("@")) return null;
  return {
    email: user.email.trim().toLowerCase(),
    name: typeof user.name === "string" ? user.name : null,
    emailVerified: user.emailVerified === true,
  };
}

/** Neon Auth's cookie secret: src/proxy.ts may run apart from the server, and both already need it. */
function signingKey(): Uint8Array {
  const key = new TextEncoder().encode(process.env.NEON_AUTH_COOKIE_SECRET?.trim());
  if (key.byteLength < 32) throw new Error("NEON_AUTH_COOKIE_SECRET must contain at least 32 bytes");
  return key;
}

export async function createGoogleReturnToken(identity: GoogleIdentity): Promise<string> {
  const now = Math.floor(Date.now() / 1_000);
  return new SignJWT({ ...identity })
    .setProtectedHeader({ alg: "HS256", typ: "JWT" })
    .setIssuer(ISSUER)
    .setAudience(AUDIENCE)
    .setIssuedAt(now)
    .setExpirationTime(now + TTL_SECONDS)
    .sign(signingKey());
}

export async function readGoogleReturnToken(token: string | undefined): Promise<GoogleIdentity | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, signingKey(), { algorithms: ["HS256"], issuer: ISSUER, audience: AUDIENCE });
    if (typeof payload.email !== "string") return null;
    return {
      email: payload.email,
      name: typeof payload.name === "string" ? payload.name : null,
      emailVerified: payload.emailVerified === true,
    };
  } catch {
    return null;
  }
}
