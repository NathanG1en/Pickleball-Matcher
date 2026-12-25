import "server-only";

import { createHash } from "node:crypto";
import { jwtVerify, SignJWT } from "jose";

import { getPlayerSessionSigningKey } from "@/lib/auth/session-secret";

/** How long an end-session code works. */
export const CONFIRMATION_MINUTES = 5;
const AUDIENCE = "mcp-end-session";

export interface EndSessionSubject {
  readonly connectionId: string;
  readonly sessionId: string;
  /** A fingerprint of the session as it was summarized, so a changed session needs a new code. */
  readonly state: string;
}

export const fingerprint = (value: unknown): string =>
  createHash("sha256").update(JSON.stringify(value)).digest("base64url").slice(0, 22);

export async function createEndSessionCode(subject: EndSessionSubject, now: Date): Promise<string> {
  const issuedAt = Math.floor(now.getTime() / 1000);
  return new SignJWT({ session: subject.sessionId, state: subject.state })
    .setProtectedHeader({ alg: "HS256" })
    .setAudience(AUDIENCE)
    .setSubject(subject.connectionId)
    .setIssuedAt(issuedAt)
    .setExpirationTime(issuedAt + CONFIRMATION_MINUTES * 60)
    .sign(getPlayerSessionSigningKey());
}

export async function isEndSessionCode(code: string, subject: EndSessionSubject, now: Date): Promise<boolean> {
  try {
    const { payload } = await jwtVerify(code, getPlayerSessionSigningKey(), {
      algorithms: ["HS256"],
      audience: AUDIENCE,
      subject: subject.connectionId,
      currentDate: now,
    });
    return payload.session === subject.sessionId && payload.state === subject.state;
  } catch {
    return false;
  }
}
