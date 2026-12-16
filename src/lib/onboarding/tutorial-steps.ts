import type { OnboardingPageKey } from "@/lib/preferences/ui-preferences";

export type TooltipPlacement = "bottom" | "top" | "right" | "left" | "center";

export interface OnboardingStep {
  readonly id: string;
  /** Ordered list of CSS selectors to anchor the tooltip to; first visible element wins. */
  readonly targetSelectors: readonly string[];
  /** Preferred side relative to the target element when space allows. */
  readonly preferredPlacement?: TooltipPlacement;
  readonly title: string;
  /** Keep strictly to a single short sentence so each tooltip stays tiny. */
  readonly description: string;
}

export const ONBOARDING_PAGE_STEPS: Record<OnboardingPageKey, readonly OnboardingStep[]> = {
  groups: [
    {
      id: "find-groups-search",
      targetSelectors: ['[data-tour="group-search"]', "#group-search"],
      preferredPlacement: "bottom",
      title: "Find groups",
      description: "Search public groups by name here.",
    },
    {
      id: "groups-filter",
      targetSelectors: ['[data-tour="group-filter"]'],
      preferredPlacement: "bottom",
      title: "Your groups",
      description: "View your groups.",
    },
    {
      id: "join-group-action",
      targetSelectors: ['[data-tour="join-group-btn"]'],
      preferredPlacement: "top",
      title: "Join a group",
      description: "Join a group.",
    },
    {
      id: "open-group-card",
      targetSelectors: ['[data-tour="group-card"]'],
      preferredPlacement: "bottom",
      title: "Open a group",
      description: "Tap a group card to view its dashboard.",
    },
    {
      id: "create-group-trigger",
      targetSelectors: ['[data-tour="create-group-btn"]'],
      preferredPlacement: "bottom",
      title: "Create a group",
      description: "Tap + Create Group to host your own games.",
    },
  ],
  "group-dashboard": [
    {
      id: "group-join",
      targetSelectors: ['[data-tour="join-group-card"]'],
      preferredPlacement: "bottom",
      title: "Join this group",
      description: "Tap Join to enter this group's roster.",
    },
    {
      id: "group-live-session",
      targetSelectors: ['[data-testid="active-session-card"]'],
      preferredPlacement: "bottom",
      title: "Live session",
      description: "Active games appear right here at the top.",
    },
    {
      id: "group-start-session",
      targetSelectors: ['[data-tour="start-session-btn"]'],
      preferredPlacement: "bottom",
      title: "Start a session",
      description: "Start a Normal session or Open Play here.",
    },
    {
      id: "group-tabs",
      targetSelectors: ['[data-tour="group-tabs"]'],
      preferredPlacement: "bottom",
      title: "Group tabs",
      description: "Browse Roster, Leaderboard, and Activity here.",
    },
    {
      id: "group-options",
      targetSelectors: ['[data-tour="group-options-btn"]'],
      preferredPlacement: "bottom",
      title: "Group settings",
      description: "Manage group settings or leave the group here.",
    },
  ],
  "create-group": [
    {
      id: "create-group-setup",
      targetSelectors: ['[data-tour="create-group-form"]', "#group-name"],
      preferredPlacement: "bottom",
      title: "Create a group",
      description: "Name your group and choose Public or invite-only.",
    },
  ],
  "session-new": [
    {
      id: "session-format-normal",
      targetSelectors: ['[data-testid="select-normal-session-button"]'],
      preferredPlacement: "top",
      title: "Normal session",
      description: "Auto-balanced 2v2 rounds with fair sit-outs.",
    },
    {
      id: "session-format-open-play",
      targetSelectors: ['[data-testid="select-open-play-button"]'],
      preferredPlacement: "top",
      title: "Open Play",
      description: "Drop-in play where players self-organize courts.",
    },
  ],
  "session-live": [
    {
      id: "record-normal-games",
      targetSelectors: ['[data-testid="court-match-1"]'],
      preferredPlacement: "bottom",
      title: "Scoring rounds",
      description: "Type court scores or tap Win—results auto-save.",
    },
    {
      id: "open-play-checkin",
      targetSelectors: ['[data-testid="join-open-play-button"]'],
      preferredPlacement: "bottom",
      title: "Join Open Play",
      description: "Check in here to get on court and log games.",
    },
    {
      id: "record-open-play-games",
      targetSelectors: ['[data-testid="submit-game-card"]'],
      preferredPlacement: "top",
      title: "Log a game",
      description: "Pick players, then tap a winner or enter scores.",
    },
  ],
  profile: [
    {
      id: "player-profile",
      targetSelectors: ['[data-tour="profile-header"]', '[data-tour="nav-profile"]'],
      preferredPlacement: "bottom",
      title: "Your profile",
      description: "Check your rating, stats, chemistry, and settings.",
    },
  ],
  training: [
    {
      id: "training-hub",
      targetSelectors: ['[data-tour="training-tabs"]', '[data-tour="nav-training"]'],
      preferredPlacement: "bottom",
      title: "Training",
      description: "Log drills and weekly plans with no rating impact.",
    },
  ],
};

export const START_ONBOARDING_TOUR_EVENT = "pickleball:start-onboarding-tour";

export function dispatchStartOnboardingTour(): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent(START_ONBOARDING_TOUR_EVENT));
}

/** Maps a pathname (+ optional query string) to its contextual onboarding page key, if any. */
export function resolveOnboardingPageKey(
  pathname: string,
  search = "",
): OnboardingPageKey | null {
  if (pathname === "/players/groups") {
    const params = new URLSearchParams(search);
    // Do not interrupt explicit search links (?q=...)
    return params.get("q") ? null : "groups";
  }
  if (pathname === "/setup") return "create-group";
  if (pathname === "/players") return "profile";
  if (pathname === "/training") return "training";
  if (/^\/g\/[^/]+$/.test(pathname)) return "group-dashboard";
  if (/^\/g\/[^/]+\/sessions\/new$/.test(pathname)) return "session-new";
  if (/^\/g\/[^/]+\/sessions\/[^/]+$/.test(pathname)) return "session-live";
  return null;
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
