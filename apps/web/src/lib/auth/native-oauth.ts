import "server-only";

import { createRemoteJWKSet, jwtVerify } from "jose";

export type NativeOAuthProvider = "apple" | "google";

export interface VerifiedNativeOAuthIdentity {
  readonly provider: NativeOAuthProvider;
  readonly providerUserId: string;
  readonly email: string | null;
  readonly emailVerified: boolean;
  readonly name: string | null;
}

const APPLE_JWKS = createRemoteJWKSet(new URL("https://appleid.apple.com/auth/keys"));
const GOOGLE_JWKS = createRemoteJWKSet(new URL("https://www.googleapis.com/oauth2/v3/certs"));

function configuredAudiences(envKeys: readonly string[]): string[] {
  return envKeys
    .flatMap((key) => (process.env[key] ?? "").split(","))
    .map((value) => value.trim())
    .filter(Boolean);
}

/** Verifies a Sign in with Apple identity token (JWT) against Apple's JWKS. */
export async function verifyAppleIdToken(idToken: string): Promise<VerifiedNativeOAuthIdentity> {
  const audiences = configuredAudiences(["APPLE_CLIENT_ID", "APPLE_BUNDLE_ID", "APPLE_SERVICE_ID"]);
  if (audiences.length === 0) {
    throw new Error("Sign in with Apple is not configured on this server.");
  }

  const { payload } = await jwtVerify(idToken, APPLE_JWKS, {
    issuer: "https://appleid.apple.com",
    audience: audiences,
  });

  if (typeof payload.sub !== "string" || !payload.sub) {
    throw new Error("Apple token is missing subject.");
  }

  const email = typeof payload.email === "string" ? payload.email.trim().toLowerCase() : null;
  const emailVerified = payload.email_verified === true || payload.email_verified === "true";

  return {
    provider: "apple",
    providerUserId: payload.sub,
    email,
    emailVerified,
    name: null,
  };
}

/** Verifies a native Google Sign-In ID token (JWT) against Google's JWKS. */
export async function verifyGoogleIdToken(idToken: string): Promise<VerifiedNativeOAuthIdentity> {
  const audiences = configuredAudiences([
    "GOOGLE_CLIENT_ID",
    "GOOGLE_IOS_CLIENT_ID",
    "GOOGLE_ANDROID_CLIENT_ID",
  ]);
  if (audiences.length === 0) {
    throw new Error("Google Sign-In is not configured on this server.");
  }

  const { payload } = await jwtVerify(idToken, GOOGLE_JWKS, {
    issuer: ["https://accounts.google.com", "accounts.google.com"],
    audience: audiences,
  });

  if (typeof payload.sub !== "string" || !payload.sub) {
    throw new Error("Google token is missing subject.");
  }

  const email = typeof payload.email === "string" ? payload.email.trim().toLowerCase() : null;
  const emailVerified = payload.email_verified === true || payload.email_verified === "true";
  const name = typeof payload.name === "string" ? payload.name.trim() : null;

  return {
    provider: "google",
    providerUserId: payload.sub,
    email,
    emailVerified,
    name: name || null,
  };
}
