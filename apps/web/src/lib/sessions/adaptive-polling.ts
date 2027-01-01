export const ACTIVE_SESSION_POLL_INTERVAL_MS = 2_000;
export const BACKGROUND_SESSION_POLL_INTERVAL_MS = 20_000;
export const SESSION_POLL_JITTER_RATIO = 0.1;
/** The longest wait between polls after repeated failures (#292). */
export const MAX_SESSION_POLL_BACKOFF_MS = 60_000;

/**
 * The wait before the next live-session poll. Each failure in a row since the last success
 * doubles it, up to a minute, so a server error or a dropped connection isn't hammered every
 * two seconds; one success brings it back to normal.
 */
export function getSessionPollDelay(isBackground: boolean, random = Math.random, failures = 0): number {
  const baseDelay = isBackground
    ? BACKGROUND_SESSION_POLL_INTERVAL_MS
    : ACTIVE_SESSION_POLL_INTERVAL_MS;
  const backedOff = Math.max(baseDelay, Math.min(baseDelay * 2 ** Math.min(failures, 10), MAX_SESSION_POLL_BACKOFF_MS));
  const jitter = 1 + (random() * 2 - 1) * SESSION_POLL_JITTER_RATIO;
  return Math.round(backedOff * jitter);
}
