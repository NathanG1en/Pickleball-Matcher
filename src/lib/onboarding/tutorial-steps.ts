export type TutorialSandboxView =
  | "groups"
  | "group-dashboard"
  | "create-group"
  | "host-dashboard"
  | "host-session-picker"
  | "normal-session"
  | "open-play";

export type TooltipPlacement = "bottom" | "top" | "right" | "left" | "center";

export interface OnboardingStep {
  readonly id: string;
  /** Route to navigate to when stepping to this step (omit to stay on the current route). */
  readonly route?: string;
  /** Which view the /tutorial interactive sandbox renders for this step. */
  readonly sandboxView?: TutorialSandboxView;
  /** Ordered list of CSS selectors to anchor the tooltip to; first visible element wins. */
  readonly targetSelectors?: readonly string[];
  /** Preferred side relative to the target element when space allows. */
  readonly preferredPlacement?: TooltipPlacement;
  readonly title: string;
  /** Keep strictly to a single short sentence so each tooltip stays tiny. */
  readonly description: string;
  /** When true, clicking the highlighted target element automatically advances to the next step. */
  readonly advanceOnTargetClick?: boolean;
  readonly primaryLabel?: string;
}

export const ONBOARDING_STEPS: readonly OnboardingStep[] = [
  {
    id: "find-groups-search",
    route: "/tutorial",
    sandboxView: "groups",
    targetSelectors: ['[data-tour="group-search"]', "#tutorial-group-search"],
    preferredPlacement: "bottom",
    title: "Find groups",
    description: "Search public groups by name here.",
  },
  {
    id: "groups-filter",
    route: "/tutorial",
    sandboxView: "groups",
    targetSelectors: ['[data-tour="group-filter"]'],
    preferredPlacement: "bottom",
    title: "Your groups",
    description: "View your groups.",
  },
  {
    id: "join-group-action",
    route: "/tutorial",
    sandboxView: "groups",
    targetSelectors: ['[data-tour="join-group-btn"]'],
    preferredPlacement: "top",
    title: "Join a group",
    description: "Join a group.",
  },
  {
    id: "open-group-card",
    route: "/tutorial",
    sandboxView: "groups",
    targetSelectors: ['[data-tour="group-card"]'],
    preferredPlacement: "bottom",
    title: "Open a group",
    description: "Tap a group card to view its dashboard.",
  },
  {
    id: "explore-group-tabs",
    route: "/tutorial",
    sandboxView: "group-dashboard",
    targetSelectors: ['[data-tour="group-tabs"]'],
    preferredPlacement: "bottom",
    title: "Group tabs",
    description: "Browse Roster, Leaderboard, and Activity here.",
  },
  {
    id: "explore-group-live",
    route: "/tutorial",
    sandboxView: "group-dashboard",
    targetSelectors: ['[data-tour="active-session-card"]'],
    preferredPlacement: "bottom",
    title: "Live sessions",
    description: "Active games appear at the top of the group.",
  },
  {
    id: "create-group-trigger",
    route: "/tutorial",
    sandboxView: "groups",
    targetSelectors: ['[data-tour="create-group-btn"]'],
    preferredPlacement: "bottom",
    title: "Create a group",
    description: "Tap + Create Group to host your own games.",
  },
  {
    id: "create-group-setup",
    route: "/tutorial",
    sandboxView: "create-group",
    targetSelectors: ['[data-tour="create-group-form"]'],
    preferredPlacement: "bottom",
    title: "Group setup",
    description: "Name your group and tap Create Group.",
  },
  {
    id: "host-start-session",
    route: "/tutorial",
    sandboxView: "host-dashboard",
    targetSelectors: ['[data-tour="start-session-btn"]'],
    preferredPlacement: "bottom",
    title: "Start a session",
    description: "Your group is ready—tap Start New Session to play.",
  },
  {
    id: "session-type-normal",
    route: "/tutorial",
    sandboxView: "host-session-picker",
    targetSelectors: ['[data-tour="choose-normal-session"]'],
    preferredPlacement: "bottom",
    title: "Normal sessions",
    description: "Auto-balanced 2v2 rounds with fair sit-outs.",
  },
  {
    id: "record-normal-games",
    route: "/tutorial",
    sandboxView: "normal-session",
    targetSelectors: ['[data-tour="score-card"]'],
    preferredPlacement: "bottom",
    title: "Scoring rounds",
    description: "Type court scores or tap Win—results auto-save.",
  },
  {
    id: "session-type-open-play",
    route: "/tutorial",
    sandboxView: "host-session-picker",
    targetSelectors: ['[data-tour="choose-open-play"]'],
    preferredPlacement: "top",
    title: "Open Play",
    description: "Drop-in play where players self-organize courts.",
  },
  {
    id: "record-open-play-games",
    route: "/tutorial",
    sandboxView: "open-play",
    targetSelectors: ['[data-tour="open-play-score-card"]'],
    preferredPlacement: "top",
    title: "Logging Open Play",
    description: "Check in, pick players, then log your score.",
  },
  {
    id: "player-profile",
    route: "/players",
    targetSelectors: ['[data-tour="profile-header"]', '[data-tour="nav-profile"]'],
    preferredPlacement: "bottom",
    title: "Your profile",
    description: "Check your rating, stats, chemistry, and settings.",
  },
  {
    id: "training-hub",
    route: "/training",
    targetSelectors: ['[data-tour="training-tabs"]', '[data-tour="nav-training"]'],
    preferredPlacement: "bottom",
    title: "Training",
    description: "Log drills and weekly plans with no rating impact.",
  },
  {
    id: "tour-complete",
    route: "/players/groups",
    targetSelectors: ['[data-tour="nav-groups"]'],
    preferredPlacement: "bottom",
    title: "Ready to play!",
    description: "Join a group to start, or replay from ···.",
    primaryLabel: "Let's Play →",
  },
];

export const START_ONBOARDING_TOUR_EVENT = "pickleball:start-onboarding-tour";
export const ONBOARDING_STEP_CHANGE_EVENT = "pickleball:onboarding-step-change";
export const STOP_ONBOARDING_TOUR_EVENT = "pickleball:stop-onboarding-tour";
const ACTIVE_TOUR_STORAGE_KEY = "pickleball_onboarding_active_v1";

export interface ActiveTourSessionState {
  readonly active: boolean;
  readonly stepIndex: number;
}

export function dispatchStartOnboardingTour(): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent(START_ONBOARDING_TOUR_EVENT));
}

export function dispatchStopOnboardingTour(): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent(STOP_ONBOARDING_TOUR_EVENT));
}

export function dispatchOnboardingStepChange(stepIndex: number): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent(ONBOARDING_STEP_CHANGE_EVENT, { detail: { stepIndex } }));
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

export interface TourPopoverLayout {
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly placement: TooltipPlacement;
  /** Offset in px from popup left (for top/bottom) or popup top (for left/right) for the pointer arrow. */
  readonly arrowOffset: number;
}

export const TOUR_POPOVER_MAX_WIDTH = 224;

/**
 * Computes compact, viewport-clamped fixed coordinates for an onboarding tooltip anchored to a
 * target rect (or centered when no target rect is present), respecting preferredPlacement when
 * space permits and reserving clearance for the sticky top bar and mobile bottom navigation.
 */
export function computeTourPopoverLayout(
  targetRect: TourRect | null,
  popoverSize: { width: number; height: number },
  viewport: { width: number; height: number },
  preferredPlacement?: TooltipPlacement,
): TourPopoverLayout {
  const margin = 12;
  const gap = 14;
  const topSafe = viewport.width >= 768 ? 72 : 60;
  const bottomSafe = viewport.width >= 768 ? 16 : 84;
  const maxWidth = Math.min(TOUR_POPOVER_MAX_WIDTH, viewport.width - margin * 2);
  const width = Math.min(maxWidth, popoverSize.width > 0 ? popoverSize.width : maxWidth);
  const height = popoverSize.height > 0 ? popoverSize.height : 112;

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

  const fits = (side: TooltipPlacement): boolean => {
    if (side === "bottom") return spaceBelow >= height + gap;
    if (side === "top") return spaceAbove >= height + gap;
    if (side === "right") return viewport.width >= 768 && spaceRight >= width + gap;
    if (side === "left") return viewport.width >= 768 && spaceLeft >= width + gap;
    return false;
  };

  let placement: TooltipPlacement = "bottom";
  if (preferredPlacement && fits(preferredPlacement)) {
    placement = preferredPlacement;
  } else if (fits("bottom")) {
    placement = "bottom";
  } else if (fits("top")) {
    placement = "top";
  } else if (fits("right")) {
    placement = "right";
  } else if (fits("left")) {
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

  const arrowPadding = 18;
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

/** Routes where the onboarding tutorial auto-starts. */
export function shouldAutoStartOnboarding(pathname: string): boolean {
  return pathname === "/tutorial";
}
