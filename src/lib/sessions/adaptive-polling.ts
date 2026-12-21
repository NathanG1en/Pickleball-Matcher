export const ACTIVE_SESSION_POLL_INTERVAL_MS = 2_000;
export const BACKGROUND_SESSION_POLL_INTERVAL_MS = 20_000;
export const SESSION_POLL_JITTER_RATIO = 0.1;

export function getSessionPollDelay(isBackground: boolean, random = Math.random): number {
  const baseDelay = isBackground
    ? BACKGROUND_SESSION_POLL_INTERVAL_MS
    : ACTIVE_SESSION_POLL_INTERVAL_MS;
  const jitter = 1 + (random() * 2 - 1) * SESSION_POLL_JITTER_RATIO;
  return Math.round(baseDelay * jitter);
}
