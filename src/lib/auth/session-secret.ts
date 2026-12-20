import "server-only";

/** Only used outside production, so local development works without configuring secrets. */
export const DEVELOPMENT_SESSION_SECRET = "fallback-development-session-secret-32-chars!!";

/**
 * The key that signs player and guest sessions (and the short-lived pending Google sign-up).
 * The variable precedence is unchanged from before it was shared, so existing cookies stay valid.
 */
export function getPlayerSessionSigningKey(): Uint8Array {
  const secret = process.env.PLAYER_SESSION_SECRET
    ?? process.env.ORGANIZER_SESSION_SECRET
    ?? process.env.SESSION_SECRET
    ?? (process.env.NODE_ENV === "production" ? undefined : DEVELOPMENT_SESSION_SECRET);
  if (!secret || new TextEncoder().encode(secret).byteLength < 32) {
    throw new Error("PLAYER_SESSION_SECRET must contain at least 32 bytes");
  }
  return new TextEncoder().encode(secret);
}
