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

export type LoginAttemptOutcome = "check" | "failure" | "success";

export interface LoginThrottleResult {
  readonly allowed: boolean;
  readonly retryAfterSeconds: number;
}

export interface LoginThrottle {
  record(subjectHash: string, outcome: LoginAttemptOutcome, now?: Date): Promise<LoginThrottleResult>;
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

  async record(subjectHash: string, outcome: LoginAttemptOutcome, now = new Date()): Promise<LoginThrottleResult> {
    const [row] = await this.database<RateLimitRow[]>`
      select allowed, retry_after_seconds
      from check_auth_rate_limit(
        ${PLAYER_LOGIN_SCOPE}, ${subjectHash}, ${outcome}, ${now},
        ${PLAYER_LOGIN_MAX_FAILURES}, ${PLAYER_LOGIN_WINDOW_SECONDS}, ${PLAYER_LOGIN_LOCK_SECONDS}
      )
    `;
    if (!row) throw new Error("Login throttle did not return a result");
    return { allowed: row.allowed, retryAfterSeconds: row.retry_after_seconds };
  }
}

/** The same rules held in memory, for tests that run without a database. */
export class InMemoryLoginThrottle implements LoginThrottle {
  private readonly subjects = new Map<string, { failures: number; windowStart: number; lockedUntil: number | null }>();

  async record(subjectHash: string, outcome: LoginAttemptOutcome, now = new Date()): Promise<LoginThrottleResult> {
    const at = now.getTime();
    if (outcome === "success") {
      this.subjects.delete(subjectHash);
      return { allowed: true, retryAfterSeconds: 0 };
    }
    let state = this.subjects.get(subjectHash);
    if (state?.lockedUntil && state.lockedUntil > at) {
      return { allowed: false, retryAfterSeconds: Math.max(1, Math.ceil((state.lockedUntil - at) / 1_000)) };
    }
    if (!state || at >= state.windowStart + PLAYER_LOGIN_WINDOW_SECONDS * 1_000) {
      if (outcome === "check") return { allowed: true, retryAfterSeconds: 0 };
      state = { failures: 0, windowStart: at, lockedUntil: null };
    }
    if (outcome === "check") return { allowed: true, retryAfterSeconds: 0 };
    state.failures += 1;
    if (state.failures >= PLAYER_LOGIN_MAX_FAILURES) state.lockedUntil = at + PLAYER_LOGIN_LOCK_SECONDS * 1_000;
    this.subjects.set(subjectHash, state);
    return state.lockedUntil
      ? { allowed: false, retryAfterSeconds: PLAYER_LOGIN_LOCK_SECONDS }
      : { allowed: true, retryAfterSeconds: 0 };
  }
}

export function lockedOutMessage(retryAfterSeconds: number): string {
  const minutes = Math.max(1, Math.ceil(retryAfterSeconds / 60));
  return `Too many sign-in attempts. Try again in ${minutes} minute${minutes === 1 ? "" : "s"}.`;
}
