export interface OnboardingStep {
  readonly id: string;
  /** Route to navigate to when stepping to this step (omit to stay on the current route). */
  readonly route?: string;
  /** Ordered list of CSS selectors to anchor the tooltip to; first visible element wins. */
  readonly targetSelectors?: readonly string[];
  readonly title: string;
  /** Keep strictly to a single short sentence so the tooltip stays compact. */
  readonly description: string;
  /** When true, clicking the highlighted target element automatically advances to the next step. */
  readonly advanceOnTargetClick?: boolean;
  readonly primaryLabel?: string;
}

export const ONBOARDING_STEPS: readonly OnboardingStep[] = [
  {
    id: "find-groups-search",
    route: "/players/groups",
    targetSelectors: ['[data-tour="group-search"]', "#group-search", '[data-tour="home-find-groups"]'],
    title: "Find a group",
    description: "Search public groups by name, or use an invite link for private groups.",
  },
  {
    id: "groups-filter",
    route: "/players/groups",
    targetSelectors: ['[data-tour="group-filter"]'],
    title: "All & My Groups",
    description: "Switch between All public groups and My Groups you've joined.",
    advanceOnTargetClick: true,
  },
  {
    id: "join-group-action",
    route: "/players/groups",
    targetSelectors: ['[data-tour="join-group-btn"]', '[data-tour="group-list"]'],
    title: "Join in one tap",
    description: "Tap Join to enter a group's roster, or open a card to view it.",
  },
  {
    id: "explore-group",
    targetSelectors: ['[data-tour="group-tabs"]', '[data-tour="group-card"]', '[data-tour="nav-groups"]'],
    title: "Inside a group",
    description: "Check Roster, Leaderboard, Activity, and live sessions in any group.",
  },
  {
    id: "create-group-trigger",
    route: "/players/groups",
    targetSelectors: ['[data-tour="create-group-btn"]'],
    title: "Create a group",
    description: "Tap + Create Group anytime to host games and invite players.",
    advanceOnTargetClick: true,
  },
  {
    id: "create-group-setup",
    route: "/setup",
    targetSelectors: ['[data-tour="create-group-form"]', "#group-name"],
    title: "Group setup",
    description: "Name your group and choose Public (searchable) or Private (invite only).",
  },
  {
    id: "session-types",
    targetSelectors: ['[data-tour="start-session-btn"]'],
    title: "Session types",
    description: "Run auto-balanced Normal Sessions or flexible drop-in Open Play.",
  },
  {
    id: "recording-games",
    targetSelectors: ['[data-tour="score-card"]'],
    title: "Record games",
    description: "Enter scores or tap Win in Normal Sessions, or check in to log Open Play games.",
  },
  {
    id: "player-profile",
    route: "/players",
    targetSelectors: ['[data-tour="profile-header"]', '[data-tour="nav-profile"]'],
    title: "Your profile",
    description: "View your rating, stats, partner chemistry, and privacy settings here.",
  },
  {
    id: "training-hub",
    route: "/training",
    targetSelectors: ['[data-tour="training-tabs"]', '[data-tour="nav-training"]'],
    title: "Training",
    description: "Log solo or partner drills, build a weekly plan, and track personal bests.",
  },
  {
    id: "tour-complete",
    route: "/players/groups",
    targetSelectors: ['[data-tour="nav-groups"]'],
    title: "Ready to play!",
    description: "Join a group to get started, or replay this tour anytime from ···.",
    primaryLabel: "Let's Play →",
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

export const TOUR_POPOVER_MAX_WIDTH = 268;

/**
 * Computes compact, viewport-clamped fixed coordinates for an onboarding tooltip anchored to a
 * target rect (or centered when no target rect is present), reserving clearance for the sticky
 * top bar and mobile bottom navigation.
 */
export function computeTourPopoverLayout(
  targetRect: TourRect | null,
  popoverSize: { width: number; height: number },
  viewport: { width: number; height: number },
): TourPopoverLayout {
  const margin = 12;
  const gap = 10;
  const topSafe = viewport.width >= 768 ? 72 : 60;
  const bottomSafe = viewport.width >= 768 ? 16 : 84;
  const maxWidth = Math.min(TOUR_POPOVER_MAX_WIDTH, viewport.width - margin * 2);
  const width = Math.min(maxWidth, popoverSize.width > 0 ? popoverSize.width : maxWidth);
  const height = popoverSize.height > 0 ? popoverSize.height : 132;

  if (!targetRect) {
    const left = Math.max(margin, Math.round((viewport.width - width) / 2));
    const usableHeight = Math.max(100, viewport.height - topSafe - bottomSafe);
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

  const arrowPadding = 20;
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
