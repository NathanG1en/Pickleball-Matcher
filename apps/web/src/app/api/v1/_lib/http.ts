import "server-only";

import { NextResponse } from "next/server";
import { ZodError } from "zod";

import { AuthorizationError } from "@/lib/auth/authorize";
import {
  createPlayerSession,
  extractBearerToken,
  PLAYER_SESSION_COOKIE,
  PLAYER_SESSION_TTL_SECONDS,
  readPlayerSession,
} from "@/lib/auth/player-session";
import { DomainError } from "@/lib/domain/errors";
import { formatDupr } from "@/lib/domain/rating-display";
import type { PlayerAccountRecord } from "@/lib/domain/types";
import { getActionRepository } from "@/app/actions/action-context";

export class ApiHttpError extends Error {
  readonly status: number;
  readonly code: string;
  readonly field?: string;

  constructor(status: number, code: string, message: string, field?: string) {
    super(message);
    this.name = "ApiHttpError";
    this.status = status;
    this.code = code;
    this.field = field;
  }
}

export function apiOk<T>(data: T, status = 200) {
  return NextResponse.json({ ok: true as const, data }, { status });
}

export function apiError(
  error: string,
  code: string,
  status: number,
  field?: string,
) {
  return NextResponse.json(
    { ok: false as const, error, code, ...(field ? { field } : {}) },
    { status },
  );
}

/**
 * Wraps an `/api/v1/*` route handler with standardized JSON error mapping.
 * DomainError refusals map directly to HTTP 4xx with player-safe messages.
 */
export async function withApiV1(
  handler: () => Promise<NextResponse>,
): Promise<NextResponse> {
  try {
    return await handler();
  } catch (error) {
    if (error instanceof ApiHttpError) {
      return apiError(error.message, error.code, error.status, error.field);
    }
    if (error instanceof DomainError) {
      return apiError(
        error.message,
        error.code,
        error.httpStatus,
        error.field,
      );
    }
    if (error instanceof AuthorizationError) {
      return apiError("You do not have permission to perform this action.", "not_allowed", 403);
    }
    if (error instanceof ZodError) {
      const issue = error.issues[0];
      const field = issue?.path[0] ? String(issue.path[0]) : undefined;
      return apiError(issue?.message ?? "Invalid request body.", "invalid", 422, field);
    }
    return apiError("Something went wrong. Please try again.", "internal_error", 500);
  }
}

/** Parses a JSON request body, throwing a 422 ApiHttpError on malformed JSON. */
export async function parseJsonBody(request: Request): Promise<unknown> {
  try {
    return await request.json();
  } catch {
    throw new ApiHttpError(422, "invalid", "Request body must be valid JSON.");
  }
}

function readCookieValue(cookieHeader: string | null, name: string): string | undefined {
  if (!cookieHeader) return undefined;
  for (const part of cookieHeader.split(";")) {
    const [rawKey, ...rest] = part.trim().split("=");
    if (rawKey === name) return decodeURIComponent(rest.join("="));
  }
  return undefined;
}

/**
 * Authenticates an `/api/v1/*` request via `Authorization: Bearer <jwt>` first,
 * falling back to the `player_session` cookie. Verifies account existence and
 * session version (`sv`).
 */
export async function authenticateApiRequest(request: Request): Promise<string | null> {
  const token =
    extractBearerToken(request.headers.get("authorization")) ??
    readCookieValue(request.headers.get("cookie"), PLAYER_SESSION_COOKIE);
  const claims = await readPlayerSession(token);
  if (!claims) return null;
  const currentVersion = await getActionRepository().getPlayerSessionVersion(claims.accountId);
  if (currentVersion === null || currentVersion !== claims.sessionVersion) return null;
  return claims.accountId;
}

/** Returns the authenticated player account id or throws 401. */
export async function requireApiPlayer(request: Request): Promise<string> {
  const accountId = await authenticateApiRequest(request);
  if (!accountId) {
    throw new ApiHttpError(401, "unauthorized", "Sign in required.");
  }
  return accountId;
}

/** Mints a 30-day Bearer JWT for the given account at its current session version. */
export async function issueMobileSessionToken(accountId: string): Promise<{
  token: string;
  expiresAt: string;
}> {
  const version = (await getActionRepository().getPlayerSessionVersion(accountId)) ?? 0;
  const token = await createPlayerSession(accountId, version);
  const expiresAt = new Date(Date.now() + PLAYER_SESSION_TTL_SECONDS * 1_000).toISOString();
  return { token, expiresAt };
}

/** Safe self-view of a player account returned by `/api/v1/auth/*` (never exposes passwordHash). */
export interface ApiSelfAccount {
  readonly id: string;
  readonly username: string;
  readonly name: string;
  readonly gender: PlayerAccountRecord["gender"] | null;
  readonly email: string | null;
  readonly emailVerified: boolean;
  readonly skillLevel: PlayerAccountRecord["skillLevel"];
  readonly rating: number;
  readonly dupr: string;
  readonly ratedGamesPlayed: number;
  readonly isPublic: boolean;
  readonly avatarColor: string | null;
  readonly avatarIcon: string | null;
  readonly createdAt: string;
}

export function serializeSelfAccount(account: PlayerAccountRecord): ApiSelfAccount {
  const rating = account.rating ?? account.initialRating;
  return {
    id: account.id,
    username: account.username,
    name: account.name,
    gender: account.gender ?? null,
    email: account.email ?? null,
    emailVerified: account.emailVerified ?? false,
    skillLevel: account.skillLevel,
    rating,
    dupr: formatDupr(rating),
    ratedGamesPlayed: account.ratedGamesPlayed ?? 0,
    isPublic: account.isPublic ?? true,
    avatarColor: account.avatarColor ?? null,
    avatarIcon: account.avatarIcon ?? null,
    createdAt: account.createdAt.toISOString(),
  };
}
