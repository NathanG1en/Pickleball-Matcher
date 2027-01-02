import { ApiClientError } from "@relly/api-client";

/** The server's own words for a refusal, or one plain line when the request never got there. */
export function apiErrorMessage(error: unknown): string {
  return error instanceof ApiClientError ? error.message : "Couldn't reach Relly. Check your connection and try again.";
}
