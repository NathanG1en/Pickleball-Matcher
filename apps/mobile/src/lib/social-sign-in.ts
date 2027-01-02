import type { ApiClientError, OAuthExchangeResponse } from "@relly/api-client";

export type SocialProvider = "apple" | "google";

const PROVIDER_NAME: Record<SocialProvider, string> = { apple: "Apple", google: "Google" };

/** A first-time sign-in waiting for a username, gender and skill level. */
export interface PendingSocialSignup {
  readonly provider: SocialProvider;
  readonly idToken: string;
  readonly email: string | null;
  readonly suggestedName: string;
  readonly suggestedUsername: string;
}

// Kept in memory, never in the route: the token proves who the player is.
let pending: PendingSocialSignup | null = null;

export function setPendingSocialSignup(next: PendingSocialSignup | null): void {
  pending = next;
}

export function getPendingSocialSignup(): PendingSocialSignup | null {
  return pending;
}

export function pendingSignupFrom(
  idToken: string,
  response: Extract<OAuthExchangeResponse, { status: "needs_profile" }>,
): PendingSocialSignup {
  return {
    provider: response.provider,
    idToken,
    email: response.email,
    suggestedName: response.suggestedName ?? "",
    suggestedUsername: response.suggestedUsername ?? "",
  };
}

const isApiError = (error: unknown): error is ApiClientError =>
  error instanceof Error && error.name === "ApiClientError";

/** What to show when signing in fails. The server's refusals are written for players; token errors aren't. */
export function socialSignInError(provider: SocialProvider, error: unknown): string {
  const name = PROVIDER_NAME[provider];
  if (!isApiError(error)) return `${name} sign-in is unavailable right now. Use your username and password instead.`;
  if (error.code === "invalid_oauth_token") return `${name} sign-in didn't finish. Please try again.`;
  return error.message;
}

/** The same for "Finish your profile", where the token may have expired while the player typed. */
export function socialSignupError(provider: SocialProvider, error: unknown): string {
  const name = PROVIDER_NAME[provider];
  if (!isApiError(error)) return "Couldn't create your account. Please try again.";
  if (error.code === "invalid_oauth_token") {
    return `Your ${name} sign-in timed out. Go back and choose Continue with ${name} again.`;
  }
  return error.message;
}
