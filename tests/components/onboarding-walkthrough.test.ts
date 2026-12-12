import { describe, expect, it } from "vitest";
import {
  computeTourPopoverLayout,
  ONBOARDING_STEPS,
  shouldAutoStartOnboarding,
  TOUR_POPOVER_MAX_WIDTH,
} from "@/lib/onboarding/tutorial-steps";
import {
  DEFAULT_UI_PREFERENCES,
  mergeUiPreferences,
  parseUiPreferences,
} from "@/lib/preferences/ui-preferences";

describe("Onboarding tutorial steps & layout", () => {
  it("uses focused single-sentence micro-steps prioritizing joining groups and covering every area", () => {
    const ids = ONBOARDING_STEPS.map((s) => s.id);
    // First steps focus on discovering, filtering, joining, and opening groups
    expect(ids.slice(0, 5)).toEqual([
      "find-groups-search",
      "private-groups-invite",
      "groups-filter",
      "join-group-action",
      "open-group-card",
    ]);

    // Covers group dashboard, group creation, both session types, recording in both, profile, and training
    expect(ids).toContain("explore-group-tabs");
    expect(ids).toContain("explore-group-live");
    expect(ids).toContain("create-group-trigger");
    expect(ids).toContain("create-group-setup");
    expect(ids).toContain("session-type-normal");
    expect(ids).toContain("record-normal-games");
    expect(ids).toContain("session-type-open-play");
    expect(ids).toContain("record-open-play-games");
    expect(ids).toContain("player-profile");
    expect(ids).toContain("training-hub");
    expect(ids).toContain("tour-complete");

    // Every tooltip description stays strictly to 1 very short sentence
    for (const step of ONBOARDING_STEPS) {
      const sentenceCount = step.description
        .split(/[.!?]+/)
        .map((s) => s.trim())
        .filter(Boolean).length;
      expect(sentenceCount, `Step "${step.id}" should be a single sentence`).toBe(1);
      expect(step.description.length, `Step "${step.id}" should be brief`).toBeLessThanOrEqual(65);
    }
  });

  it("auto-starts only on the default post-signup routes without interrupting search or setup links", () => {
    expect(shouldAutoStartOnboarding("/players/groups", "")).toBe(true);
    expect(shouldAutoStartOnboarding("/players/groups", "?filter=my-groups")).toBe(true);
    expect(shouldAutoStartOnboarding("/", "")).toBe(true);

    expect(shouldAutoStartOnboarding("/players/groups", "?q=tuesday")).toBe(false);
    expect(shouldAutoStartOnboarding("/setup", "")).toBe(false);
    expect(shouldAutoStartOnboarding("/g/grp_123/join", "")).toBe(false);
    expect(shouldAutoStartOnboarding("/players", "")).toBe(false);
    expect(shouldAutoStartOnboarding("/training", "")).toBe(false);
  });

  it("keeps the tooltip compact and centered when no target element is present", () => {
    const layout = computeTourPopoverLayout(
      null,
      { width: 224, height: 112 },
      { width: 1280, height: 800 },
    );

    expect(layout.placement).toBe("center");
    expect(layout.width).toBeLessThanOrEqual(TOUR_POPOVER_MAX_WIDTH);
    expect(layout.left).toBe(528);
    expect(layout.top).toBeGreaterThanOrEqual(72);
    expect(layout.top + 112).toBeLessThanOrEqual(800 - 16);
  });

  it("anchors below a target near the top and flips above a target near the bottom on mobile", () => {
    const mobileViewport = { width: 375, height: 667 };

    const topTargetLayout = computeTourPopoverLayout(
      { left: 16, top: 80, width: 343, height: 44, right: 359, bottom: 124 },
      { width: 224, height: 112 },
      mobileViewport,
    );
    expect(topTargetLayout.placement).toBe("bottom");
    expect(topTargetLayout.width).toBeLessThanOrEqual(TOUR_POPOVER_MAX_WIDTH);
    expect(topTargetLayout.left).toBeGreaterThanOrEqual(12);
    expect(topTargetLayout.left + topTargetLayout.width).toBeLessThanOrEqual(375 - 12);
    expect(topTargetLayout.top).toBe(134);

    const bottomTargetLayout = computeTourPopoverLayout(
      { left: 20, top: 560, width: 100, height: 44, right: 120, bottom: 604 },
      { width: 224, height: 112 },
      mobileViewport,
    );
    expect(bottomTargetLayout.placement).toBe("top");
    expect(bottomTargetLayout.top).toBeGreaterThanOrEqual(60);
    expect(bottomTargetLayout.top + 112).toBeLessThanOrEqual(560);
  });
});

describe("UI preferences onboarding status", () => {
  it("defaults legacy preferences without onboardingStatus to completed", () => {
    expect(parseUiPreferences(null).onboardingStatus).toBe("completed");
    expect(parseUiPreferences({ confirmMatchups: true }).onboardingStatus).toBe("completed");
    expect(DEFAULT_UI_PREFERENCES.onboardingStatus).toBe("completed");
  });

  it("parses and merges pending, skipped, and completed statuses", () => {
    const pending = parseUiPreferences({ onboardingStatus: "pending" });
    expect(pending.onboardingStatus).toBe("pending");

    const skipped = mergeUiPreferences(pending, { onboardingStatus: "skipped" });
    expect(skipped.onboardingStatus).toBe("skipped");
    expect(skipped.showFirstServer).toBe(true);

    const completed = mergeUiPreferences(skipped, { onboardingStatus: "completed" });
    expect(completed.onboardingStatus).toBe("completed");
  });
});
