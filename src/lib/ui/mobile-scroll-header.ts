/**
 * Pure helpers for the mobile scroll-triggered contextual header (#338).
 * Kept DOM-free so visibility and label formatting are unit-testable in Vitest.
 */

/**
 * Decides whether the contextual mobile scroll header should be shown based on
 * the observed top-header element's IntersectionObserver entry.
 *
 * Shows only once the inline header has fully scrolled above the top edge of
 * the viewport (`!isIntersecting && rectTop <= thresholdPx`), avoiding false
 * positives when an observed element sits below the viewport.
 */
export function shouldShowScrollHeader(
  rectTop: number,
  isIntersecting: boolean,
  thresholdPx = 0,
): boolean {
  return !isIntersecting && rectTop <= thresholdPx;
}

/**
 * Formats the compact title and status text for a regular session's mobile
 * contextual header.
 */
export function formatRegularSessionScrollHeader(params: {
  readonly isCompleted: boolean;
  readonly currentRoundNumber: number | null;
  readonly sessionName: string | null;
  readonly groupName?: string;
  readonly presentCount: number;
}): {
  readonly title: string;
  readonly statusLabel: string;
  readonly isLive: boolean;
} {
  const fallbackName = params.sessionName?.trim() || params.groupName?.trim() || "Session";

  if (params.isCompleted) {
    return {
      title: fallbackName,
      statusLabel: "Completed",
      isLive: false,
    };
  }

  const title =
    params.currentRoundNumber && params.currentRoundNumber > 0
      ? `Round ${params.currentRoundNumber}`
      : fallbackName;

  const statusLabel =
    params.presentCount > 0 ? `${params.presentCount} playing` : "Live";

  return {
    title,
    statusLabel,
    isLive: true,
  };
}

/**
 * Formats the compact title and status text for an Open Play session's mobile
 * contextual header.
 */
export function formatOpenPlayScrollHeader(params: {
  readonly isSessionActive: boolean;
  readonly sessionName: string | null;
  readonly gameCount: number;
}): {
  readonly title: string;
  readonly statusLabel: string;
  readonly isLive: boolean;
} {
  const title = params.sessionName?.trim() || "Open Play";
  const gameWord = params.gameCount === 1 ? "game" : "games";
  const statusLabel =
    params.isSessionActive || params.gameCount > 0
      ? `${params.gameCount} ${gameWord}`
      : "Ended";

  return {
    title,
    statusLabel,
    isLive: params.isSessionActive,
  };
}

/**
 * Formats a concise status pill label for a court poll contextual header.
 */
export function formatPollScrollStatus(params: {
  readonly status: string;
  readonly isVotingOpen: boolean;
}): {
  readonly label: string;
  readonly tone: "live" | "confirmed" | "neutral";
} {
  if (params.status === "confirmed") {
    return { label: "Confirmed", tone: "confirmed" };
  }
  if (params.isVotingOpen) {
    return { label: "Open", tone: "live" };
  }
  return { label: "Closed", tone: "neutral" };
}
