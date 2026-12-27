import "server-only";

import { createHmac } from "node:crypto";
import type postgres from "postgres";

import { getPlayerSessionSigningKey } from "@/lib/auth/session-secret";

/**
 * Throttles repeated failed player sign-ins (#220). A sign-in subject is the identifier typed
 * (username or email) together with the client's address, so one attacker cannot lock a
 * player out from everywhere, and a busy shared network does not lock out other players.
 */
export const PLAYER_LOGIN_SCOPE = "player-login";
export const PLAYER_LOGIN_MAX_FAILURES = 10;
export const PLAYER_LOGIN_WINDOW_SECONDS = 15 * 60;
export const PLAYER_LOGIN_LOCK_SECONDS = 15 * 60;

/** How many failures a subject gets in a window, and how long it is then locked out. */
export interface AttemptLimit {
  readonly scope: string;
  readonly maxFailures: number;
  readonly windowSeconds: number;
  readonly lockSeconds: number;
}

export const PLAYER_LOGIN_LIMIT: AttemptLimit = {
  scope: PLAYER_LOGIN_SCOPE,
  maxFailures: PLAYER_LOGIN_MAX_FAILURES,
  windowSeconds: PLAYER_LOGIN_WINDOW_SECONDS,
  lockSeconds: PLAYER_LOGIN_LOCK_SECONDS,
};

/**
 * A limit on every attempt, not only failures (#310). Attempts are recorded as "failure" before
 * the work is done, so parallel requests can't slip past; the first one over `allowed` locks.
 */
function attempts(scope: string, allowed: number, minutes: number): AttemptLimit {
  return { scope, maxFailures: allowed + 1, windowSeconds: minutes * 60, lockSeconds: minutes * 60 };
}

/** Limits outside sign-in (#310); the comment on each says what its subject is. */
export const AUTH_LIMITS = {
  /** Client address. Loose enough for a club signing up on one shared network. */
  signup: attempts("signup", 20, 15),
  /** Client address. */
  resetRequestClient: attempts("reset-request-client", 20, 15),
  /** Username or email typed, whether or not it has an account, so the limit reveals nothing. */
  resetRequestTarget: attempts("reset-request-target", 5, 60),
  /** Account asking for the email. */
  verificationAccount: attempts("verification-account", 5, 60),
  /** Email address receiving it. */
  verificationRecipient: attempts("verification-recipient", 5, 60),
  /** Client address. */
  codeClient: attempts("code-client", 30, 15),
  /** Email and client address together, so a stranger can't easily lock a player out. */
  code: attempts("code", 10, 15),
  /** Email from anywhere, against guessing spread over many addresses. */
  codeTarget: attempts("code-target", 50, 60),
} as const;

/** Per-account limits for routes that proxy external APIs (#324). */
export const PROXY_LIMITS = {
  /** Uncached place-autocomplete lookups proxied to Photon. */
  pollPlaces: attempts("poll-places", 40, 5),
  /** Weather forecast batch lookups proxied to Open-Meteo. */
  pollWeather: attempts("poll-weather", 30, 5),
} as const;

export type LoginAttemptOutcome = "check" | "failure" | "success";

export interface LoginThrottleResult {
  readonly allowed: boolean;
  readonly retryAfterSeconds: number;
}

export interface LoginThrottle {
  /** Counts against `limit`, the sign-in limit unless another is given. */
  record(subjectHash: string, outcome: LoginAttemptOutcome, now?: Date, limit?: AttemptLimit): Promise<LoginThrottleResult>;
}

/** An HMAC of the subject, so the store never holds raw identifiers or addresses. */
export function loginSubjectHash(identifier: string, clientAddress: string): string {
  const secret = process.env.ORGANIZER_FINGERPRINT_SECRET;
  const key = secret && new TextEncoder().encode(secret).byteLength >= 32
    ? secret
    : Buffer.from(getPlayerSessionSigningKey());
  return createHmac("sha256", key)
    .update(`${identifier.trim().toLowerCase()}|${clientAddress}`)
    .digest("hex");
}

/** The client's address as Netlify (or a standard proxy) reports it, or "unknown". */
export function clientAddressFrom(headers: { get(name: string): string | null }): string {
  const netlify = headers.get("x-nf-client-connection-ip")?.trim();
  if (netlify) return netlify.slice(0, 64);
  const forwarded = headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  if (forwarded) return forwarded.slice(0, 64);
  return "unknown";
}

interface RateLimitRow {
  readonly allowed: boolean;
  readonly retry_after_seconds: number;
}

export class PostgresLoginThrottle implements LoginThrottle {
  constructor(private readonly database: postgres.Sql) {}

  async record(subjectHash: string, outcome: LoginAttemptOutcome, now = new Date(), limit = PLAYER_LOGIN_LIMIT): Promise<LoginThrottleResult> {
    const [row] = await this.database<RateLimitRow[]>`
      select allowed, retry_after_seconds
      from check_auth_rate_limit(
        ${limit.scope}, ${subjectHash}, ${outcome}, ${now},
        ${limit.maxFailures}, ${limit.windowSeconds}, ${limit.lockSeconds}
      )
    `;
    if (!row) throw new Error("Login throttle did not return a result");
    return { allowed: row.allowed, retryAfterSeconds: row.retry_after_seconds };
  }
}

/** The same rules held in memory, for tests that run without a database. */
export class InMemoryLoginThrottle implements LoginThrottle {
  private readonly subjects = new Map<string, { failures: number; windowStart: number; lockedUntil: number | null }>();

  async record(subjectHash: string, outcome: LoginAttemptOutcome, now = new Date(), limit = PLAYER_LOGIN_LIMIT): Promise<LoginThrottleResult> {
    const at = now.getTime();
    const key = `${limit.scope}|${subjectHash}`;
    if (outcome === "success") {
      this.subjects.delete(key);
      return { allowed: true, retryAfterSeconds: 0 };
    }
    let state = this.subjects.get(key);
    if (state?.lockedUntil && state.lockedUntil > at) {
      return { allowed: false, retryAfterSeconds: Math.max(1, Math.ceil((state.lockedUntil - at) / 1_000)) };
    }
    if (!state || at >= state.windowStart + limit.windowSeconds * 1_000) {
      if (outcome === "check") return { allowed: true, retryAfterSeconds: 0 };
      state = { failures: 0, windowStart: at, lockedUntil: null };
    }
    if (outcome === "check") return { allowed: true, retryAfterSeconds: 0 };
    state.failures += 1;
    if (state.failures >= limit.maxFailures) state.lockedUntil = at + limit.lockSeconds * 1_000;
    this.subjects.set(key, state);
    return state.lockedUntil
      ? { allowed: false, retryAfterSeconds: limit.lockSeconds }
      : { allowed: true, retryAfterSeconds: 0 };
  }
}

/**
 * The address for limits that count a whole client, or null when it can't tell clients apart:
 * no address was reported, or the request came from this machine (local development and tests).
 */
export function limitableAddress(address: string): string | null {
  return address === "unknown" || address === "::1" || /^(::ffff:)?127\./.test(address) ? null : address;
}

export function lockedOutMessage(retryAfterSeconds: number, attempts = "sign-in attempts"): string {
  const minutes = Math.max(1, Math.ceil(retryAfterSeconds / 60));
  return `Too many ${attempts}. Try again in ${minutes} minute${minutes === 1 ? "" : "s"}.`;
}
