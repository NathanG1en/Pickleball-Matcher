import "server-only";

import { SignJWT, jwtVerify } from "jose";
import { randomUUID } from "node:crypto";
import { getPlayerSessionSigningKey } from "@/lib/auth/session-secret";

export const PLAYER_SESSION_COOKIE = "player_session";
const SESSION_ISSUER = "pickleball-matchmaker";
const SESSION_AUDIENCE = "pickleball-player";
export const PLAYER_SESSION_TTL_SECONDS = 60 * 60 * 24 * 30;
const SESSION_TTL_SECONDS = PLAYER_SESSION_TTL_SECONDS;

/** Parses `Authorization: Bearer <token>` (case-insensitive scheme), returning the raw token or undefined. */
export function extractBearerToken(authorizationHeader: string | null | undefined): string | undefined {
  if (!authorizationHeader) return undefined;
  const match = /^Bearer\s+(\S+)$/i.exec(authorizationHeader.trim());
  return match?.[1];
}

/** The key that signs player sessions; also signs the short-lived pending Google sign-up. */
export function getSecret(): Uint8Array {
  return getPlayerSessionSigningKey();
}

/**
 * Signs a player session. `sessionVersion` is the account's current session version: when a
 * password changes the version moves on and older cookies are refused (#220).
 */
export async function createPlayerSession(accountId: string, sessionVersion = 0) {
  const now = Math.floor(Date.now() / 1_000);
  return new SignJWT({ accountId, sv: sessionVersion })
    .setProtectedHeader({ alg: "HS256", typ: "JWT" })
    .setIssuer(SESSION_ISSUER)
    .setAudience(SESSION_AUDIENCE)
    .setSubject(accountId)
    .setJti(randomUUID())
    .setIssuedAt(now)
    .setExpirationTime(now + SESSION_TTL_SECONDS)
    .sign(getSecret());
}

export interface PlayerSessionClaims {
  readonly accountId: string;
  /** The account session version the cookie was issued at; cookies from before #220 count as 0. */
  readonly sessionVersion: number;
}

export async function readPlayerSession(token: string | undefined): Promise<PlayerSessionClaims | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, getSecret(), {
      algorithms: ["HS256"],
      issuer: SESSION_ISSUER,
      audience: SESSION_AUDIENCE,
    });
    if (typeof payload.accountId !== "string" || payload.sub !== payload.accountId) return null;
    const sessionVersion = payload.sv === undefined ? 0 : payload.sv;
    if (typeof sessionVersion !== "number" || !Number.isSafeInteger(sessionVersion) || sessionVersion < 0) return null;
    return { accountId: payload.accountId, sessionVersion };
  } catch {
    return null;
  }
}

export const playerSessionCookieOptions = {
  httpOnly: true,
  secure: process.env.SESSION_COOKIE_SECURE === "true" || process.env.NODE_ENV === "production",
  sameSite: "lax" as const,
  path: "/",
  maxAge: SESSION_TTL_SECONDS,
};
