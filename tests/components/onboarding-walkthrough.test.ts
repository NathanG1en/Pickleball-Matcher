import { describe, expect, it } from "vitest";
import {
  computeTourPopoverLayout,
  ONBOARDING_PAGE_STEPS,
  resolveOnboardingPageKey,
  TOUR_POPOVER_MAX_WIDTH,
} from "@/lib/onboarding/tutorial-steps";
import {
  DEFAULT_UI_PREFERENCES,
  mergeUiPreferences,
  ONBOARDING_PAGE_KEYS,
  parseUiPreferences,
} from "@/lib/preferences/ui-preferences";

describe("Contextual per-page onboarding tips & layout", () => {
  it("defines concise single-sentence tooltips for every major page area", () => {
    for (const pageKey of ONBOARDING_PAGE_KEYS) {
      const steps = ONBOARDING_PAGE_STEPS[pageKey];
      expect(steps.length, `Page "${pageKey}" should have at least 1 tip`).toBeGreaterThan(0);

      for (const step of steps) {
        const sentenceCount = step.description
          .split(/[.!?]+/)
          .map((s) => s.trim())
          .filter(Boolean).length;
        expect(sentenceCount, `Step "${step.id}" should be a single sentence`).toBe(1);
        expect(step.description.length, `Step "${step.id}" should be brief`).toBeLessThanOrEqual(65);
      }
    }

    // Groups page covers search, filter ("View your groups."), join ("Join a group."), open card, create group
    const groupIds = ONBOARDING_PAGE_STEPS.groups.map((s) => s.id);
    expect(groupIds).toEqual([
      "find-groups-search",
      "groups-filter",
      "join-group-action",
      "open-group-card",
      "create-group-trigger",
    ]);
    expect(ONBOARDING_PAGE_STEPS.groups[1].description).toBe("View your groups.");
    expect(ONBOARDING_PAGE_STEPS.groups[2].description).toBe("Join a group.");
    expect(ONBOARDING_PAGE_STEPS.groups[2].preferredPlacement).toBe("top");
    expect(ONBOARDING_PAGE_STEPS.groups[3].preferredPlacement).toBe("bottom");

    // Group dashboard covers joining, live session, starting a session, tabs, and options/leaving
    const dashboardIds = ONBOARDING_PAGE_STEPS["group-dashboard"].map((s) => s.id);
    expect(dashboardIds).toEqual([
      "group-join",
      "group-live-session",
      "group-start-session",
      "group-tabs",
      "group-options",
    ]);
  });

  it("maps routes to their contextual onboarding page key", () => {
    expect(resolveOnboardingPageKey("/players/groups", "")).toBe("groups");
    expect(resolveOnboardingPageKey("/players/groups", "?q=tuesday")).toBeNull();
    expect(resolveOnboardingPageKey("/g/grp_123")).toBe("group-dashboard");
    expect(resolveOnboardingPageKey("/g/grp_123/players")).toBeNull();
    expect(resolveOnboardingPageKey("/setup")).toBe("create-group");
    expect(resolveOnboardingPageKey("/g/grp_123/sessions/new")).toBe("session-new");
    expect(resolveOnboardingPageKey("/g/grp_123/sessions/ses_456")).toBe("session-live");
    expect(resolveOnboardingPageKey("/players")).toBe("profile");
    expect(resolveOnboardingPageKey("/training")).toBe("training");
    expect(resolveOnboardingPageKey("/")).toBeNull();
  });

  it("respects preferredPlacement='top' so the Join tooltip stays above group cards", () => {
    const viewport = { width: 390, height: 844 };
    const joinBtnRect = { left: 290, top: 270, width: 64, height: 34, right: 354, bottom: 304 };

    const layout = computeTourPopoverLayout(
      joinBtnRect,
      { width: 224, height: 112 },
      viewport,
      "top",
    );

    expect(layout.placement).toBe("top");
    expect(layout.top + 112).toBeLessThanOrEqual(joinBtnRect.top);
    expect(layout.width).toBeLessThanOrEqual(TOUR_POPOVER_MAX_WIDTH);
  });

  it("respects preferredPlacement='bottom' so the group card tooltip sits below the card", () => {
    const viewport = { width: 390, height: 844 };
    const cardRect = { left: 16, top: 240, width: 358, height: 86, right: 374, bottom: 326 };

    const layout = computeTourPopoverLayout(
      cardRect,
      { width: 224, height: 112 },
      viewport,
      "bottom",
    );

    expect(layout.placement).toBe("bottom");
    expect(layout.top).toBeGreaterThanOrEqual(cardRect.bottom + 14);
  });
});

describe("UI preferences onboarding status & seen pages", () => {
  it("defaults legacy preferences without onboarding fields to completed and empty seen pages", () => {
    expect(parseUiPreferences(null).onboardingStatus).toBe("completed");
    expect(parseUiPreferences(null).seenOnboardingPages).toEqual([]);
    expect(DEFAULT_UI_PREFERENCES.onboardingStatus).toBe("completed");
    expect(DEFAULT_UI_PREFERENCES.seenOnboardingPages).toEqual([]);
  });

  it("tracks seen pages individually and resets cleanly on replay", () => {
    const pending = parseUiPreferences({ onboardingStatus: "pending" });
    const afterGroups = mergeUiPreferences(pending, { markOnboardingPageSeen: "groups" });
    expect(afterGroups.seenOnboardingPages).toEqual(["groups"]);

    const afterDashboard = mergeUiPreferences(afterGroups, {
      markOnboardingPageSeen: "group-dashboard",
    });
    expect(afterDashboard.seenOnboardingPages).toEqual(["groups", "group-dashboard"]);

    const replayed = mergeUiPreferences(afterDashboard, {
      onboardingStatus: "pending",
      resetOnboardingPages: true,
    });
    expect(replayed.onboardingStatus).toBe("pending");
    expect(replayed.seenOnboardingPages).toEqual([]);
  });
});
