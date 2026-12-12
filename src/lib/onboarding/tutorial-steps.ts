export interface OnboardingStepDetail {
  readonly label: string;
  readonly text: string;
}

export interface OnboardingStep {
  readonly id: string;
  /** Route to navigate to when stepping to this step (omit to stay on the current route). */
  readonly route?: string;
  /** Ordered list of CSS selectors to anchor the tooltip to; first visible element wins. */
  readonly targetSelectors?: readonly string[];
  readonly title: string;
  readonly description: string;
  readonly details?: readonly OnboardingStepDetail[];
  readonly actionHint?: string;
  /** When true, clicking the highlighted target element automatically advances to the next step. */
  readonly advanceOnTargetClick?: boolean;
  readonly primaryLabel?: string;
}

export const ONBOARDING_STEPS: readonly OnboardingStep[] = [
  {
    id: "find-groups-search",
    route: "/players/groups",
    targetSelectors: ['[data-tour="group-search"]', "#group-search", '[data-tour="home-find-groups"]'],
    title: "Find a group to join",
    description:
      "Search public pickleball groups by name right here. Private groups stay hidden—ask an organizer for an invite link to join those directly.",
    actionHint: "Type a group name to filter, or tap Next.",
  },
  {
    id: "groups-filter",
    route: "/players/groups",
    targetSelectors: ['[data-tour="group-filter"]'],
    title: "Switch between All & My Groups",
    description:
      "Browse All public groups to discover new play, or tap My Groups anytime to jump straight back to groups you've joined or host.",
    actionHint: "Try switching tabs, or tap Next.",
    advanceOnTargetClick: true,
  },
  {
    id: "join-group-action",
    route: "/players/groups",
    targetSelectors: ['[data-tour="join-group-btn"]', '[data-tour="group-list"]'],
    title: "Join in one tap",
    description:
      "Tap Join on any public group to jump onto its roster right away. Got a share link from a friend? Opening it takes you straight to that group's Join page.",
    details: [
      {
        label: "Instant roster spot",
        text: "Your account rating carries over automatically when you join.",
      },
      {
        label: "Open any group",
        text: "Tap a group card to see its roster, leaderboard, and live courts.",
      },
    ],
  },
  {
    id: "explore-group",
    targetSelectors: ['[data-tour="group-tabs"]', '[data-tour="group-card"]', '[data-tour="nav-groups"]'],
    title: "Looking inside a group",
    description:
      "Every group dashboard keeps play organized in three tabs, plus a live banner at the top whenever a session is running:",
    details: [
      {
        label: "Roster",
        text: "See players, ratings, and Host/Organizer roles. Tap anyone to preview their profile.",
      },
      {
        label: "Leaderboard",
        text: "Ranks group members once they've played at least 5 rated games.",
      },
      {
        label: "Activity",
        text: "Review past session summaries, tournaments, and weekly group training plans.",
      },
    ],
  },
  {
    id: "create-group-trigger",
    route: "/players/groups",
    targetSelectors: ['[data-tour="create-group-btn"]'],
    title: "Want to run your own group?",
    description:
      "Tap + Create Group whenever you're ready to organize games. You'll become the host, add players or guests, and share invite links.",
    actionHint: "Click + Create Group to preview setup, or tap Next.",
    advanceOnTargetClick: true,
  },
  {
    id: "create-group-setup",
    route: "/setup",
    targetSelectors: ['[data-tour="create-group-form"]', "#group-name"],
    title: "Name it & choose visibility",
    description:
      "Enter a unique group name and check Public if you want players to find it in Search. Leave it unchecked for invite-only groups. You don't need to create one now—tap Next to keep touring.",
  },
  {
    id: "session-types",
    targetSelectors: ['[data-tour="start-session-btn"]'],
    title: "Two types of sessions",
    description:
      "Inside any group, organizers tap Start New Session and pick the format that fits the day:",
    details: [
      {
        label: "Normal Session",
        text: "Auto-balanced 2v2 rounds, fair sit-out rotation, and synchronized courts for organized play.",
      },
      {
        label: "Open Play",
        text: "Flexible drop-in games—players check in, self-organize courts, and log matches anytime.",
      },
    ],
  },
  {
    id: "recording-games",
    targetSelectors: ['[data-tour="score-card"]'],
    title: "How to record games",
    description: "Logging scores is quick and courtside-ready in both session formats:",
    details: [
      {
        label: "Normal Session",
        text: "Type each team's score on the court card (or tap Win)—results auto-save. Once all courts finish, tap Save & Start Next Round.",
      },
      {
        label: "Open Play",
        text: "Check in first, pick 2v2, 1v1, or 2v1, select players, then tap a quick winner (sets 11) or enter scores. Singles & 2v1 stay unrated.",
      },
    ],
  },
  {
    id: "player-profile",
    route: "/players",
    targetSelectors: ['[data-tour="profile-header"]', '[data-tour="nav-profile"]'],
    title: "Your player profile",
    description:
      "Track your Skill Tier, Rating, Overall Stats, Best Partner Chemistry, Score History, and Practice Profile here. Tap Edit Profile or ··· → Settings to customize your avatar and privacy.",
  },
  {
    id: "training-hub",
    route: "/training",
    targetSelectors: ['[data-tour="training-tabs"]', '[data-tour="nav-training"]'],
    title: "Level up in Training",
    description:
      "Practice solo or with a partner without affecting your Elo rating. Build My Training Week (up to 6 drills), explore the Drill Library, tap any drill to log attempts, and track Personal Bests & streaks.",
  },
  {
    id: "tour-complete",
    route: "/players/groups",
    targetSelectors: ['[data-tour="nav-groups"]'],
    title: "You're ready to play!",
    description:
      "Head to Groups to join your first game, or replay this walkthrough anytime from the ··· menu.",
    primaryLabel: "Start Playing →",
  },
];

export const START_ONBOARDING_TOUR_EVENT = "pickleball:start-onboarding-tour";
const ACTIVE_TOUR_STORAGE_KEY = "pickleball_onboarding_active_v1";

export interface ActiveTourSessionState {
  readonly active: boolean;
  readonly stepIndex: number;
}

export function dispatchStartOnboardingTour(): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent(START_ONBOARDING_TOUR_EVENT));
}

export function loadActiveTourState(): ActiveTourSessionState | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.sessionStorage.getItem(ACTIVE_TOUR_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<ActiveTourSessionState>;
    if (
      typeof parsed.active === "boolean" &&
      typeof parsed.stepIndex === "number" &&
      Number.isInteger(parsed.stepIndex) &&
      parsed.stepIndex >= 0 &&
      parsed.stepIndex < ONBOARDING_STEPS.length
    ) {
      return { active: parsed.active, stepIndex: parsed.stepIndex };
    }
    return null;
  } catch {
    return null;
  }
}

export function saveActiveTourState(state: ActiveTourSessionState): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(ACTIVE_TOUR_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // sessionStorage unavailable
  }
}

export function clearActiveTourState(): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.removeItem(ACTIVE_TOUR_STORAGE_KEY);
  } catch {
    // sessionStorage unavailable
  }
}

export interface TourRect {
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
  readonly right: number;
  readonly bottom: number;
}

export type TooltipPlacement = "bottom" | "top" | "right" | "left" | "center";

export interface TourPopoverLayout {
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly placement: TooltipPlacement;
  /** Offset in px from popup left (for top/bottom) or popup top (for left/right) for the pointer arrow. */
  readonly arrowOffset: number;
}

/**
 * Computes viewport-clamped fixed coordinates for an onboarding tooltip anchored to a target rect
 * (or centered when no target rect is present). Reserves safe clearance for the sticky top header
 * and mobile bottom navigation bar.
 */
export function computeTourPopoverLayout(
  targetRect: TourRect | null,
  popoverSize: { width: number; height: number },
  viewport: { width: number; height: number },
): TourPopoverLayout {
  const margin = 12;
  const gap = 14;
  const topSafe = viewport.width >= 768 ? 72 : 60;
  const bottomSafe = viewport.width >= 768 ? 16 : 84;
  const maxWidth = Math.min(380, viewport.width - margin * 2);
  const width = Math.min(maxWidth, popoverSize.width > 0 ? popoverSize.width : maxWidth);
  const height = popoverSize.height > 0 ? popoverSize.height : 240;

  if (!targetRect) {
    const left = Math.max(margin, Math.round((viewport.width - width) / 2));
    const usableHeight = Math.max(120, viewport.height - topSafe - bottomSafe);
    const top = Math.max(topSafe, Math.round(topSafe + Math.max(0, (usableHeight - height) / 2)));
    return { left, top, width, placement: "center", arrowOffset: width / 2 };
  }

  const spaceBelow = viewport.height - bottomSafe - targetRect.bottom;
  const spaceAbove = targetRect.top - topSafe;
  const spaceRight = viewport.width - margin - targetRect.right;
  const spaceLeft = targetRect.left - margin;

  let placement: TooltipPlacement = "bottom";
  if (spaceBelow >= height + gap) {
    placement = "bottom";
  } else if (spaceAbove >= height + gap) {
    placement = "top";
  } else if (viewport.width >= 768 && spaceRight >= width + gap) {
    placement = "right";
  } else if (viewport.width >= 768 && spaceLeft >= width + gap) {
    placement = "left";
  } else {
    placement = spaceBelow >= spaceAbove ? "bottom" : "top";
  }

  const targetCenterX = targetRect.left + targetRect.width / 2;
  const targetCenterY = targetRect.top + targetRect.height / 2;

  let left: number;
  let top: number;

  if (placement === "bottom") {
    left = targetCenterX - width / 2;
    top = targetRect.bottom + gap;
  } else if (placement === "top") {
    left = targetCenterX - width / 2;
    top = targetRect.top - height - gap;
  } else if (placement === "right") {
    left = targetRect.right + gap;
    top = targetCenterY - height / 2;
  } else {
    left = targetRect.left - width - gap;
    top = targetCenterY - height / 2;
  }

  const maxLeft = Math.max(margin, viewport.width - width - margin);
  const clampedLeft = Math.round(Math.max(margin, Math.min(left, maxLeft)));

  const maxTop = Math.max(topSafe, viewport.height - bottomSafe - height);
  const clampedTop = Math.round(Math.max(topSafe, Math.min(top, maxTop)));

  const arrowPadding = 24;
  const arrowOffset =
    placement === "bottom" || placement === "top"
      ? Math.round(
          Math.max(arrowPadding, Math.min(targetCenterX - clampedLeft, width - arrowPadding)),
        )
      : Math.round(
          Math.max(arrowPadding, Math.min(targetCenterY - clampedTop, height - arrowPadding)),
        );

  return { left: clampedLeft, top: clampedTop, width, placement, arrowOffset };
}

/** Routes where a brand-new user's pending onboarding tutorial auto-starts. */
export function shouldAutoStartOnboarding(pathname: string, search: string): boolean {
  if (pathname === "/players/groups") {
    const params = new URLSearchParams(search);
    // Do not interrupt explicit group search links (?q=...)
    return !params.get("q");
  }
  return pathname === "/";
}
