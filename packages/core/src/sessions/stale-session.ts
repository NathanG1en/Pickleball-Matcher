const STALE_SESSION_ERROR_PATTERN =
  /(?:the session changed|the round changed|a match changed|lineup is out of date|request is no longer pending|refresh (?:and|before|the|to))/i;

/**
 * Returns true when a server action error indicates the client's view of the
 * session, round, match, or partner request is stale and should be refreshed
 * automatically (especially important in installed PWAs without a reload button).
 */
export function isStaleSessionError(message: string | null | undefined): boolean {
  return Boolean(message && STALE_SESSION_ERROR_PATTERN.test(message));
}
