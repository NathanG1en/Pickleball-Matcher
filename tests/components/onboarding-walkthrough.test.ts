import { describe, expect, it } from "vitest";
import {
  computeTourPopoverLayout,
  ONBOARDING_STEPS,
  shouldAutoStartOnboarding,
} from "@/lib/onboarding/tutorial-steps";
import {
  DEFAULT_UI_PREFERENCES,
  mergeUiPreferences,
  parseUiPreferences,
} from "@/lib/preferences/ui-preferences";

describe("Onboarding tutorial steps & layout", () => {
  it("prioritizes joining groups and covers all major product areas", () => {
    const ids = ONBOARDING_STEPS.map((s) => s.id);
    // First steps focus on discovering, filtering, joining, and exploring groups
    expect(ids.slice(0, 4)).toEqual([
      "find-groups-search",
      "groups-filter",
      "join-group-action",
      "explore-group",
    ]);

    // Covers group creation, session types, recording games, profile, and training
    expect(ids).toContain("create-group-trigger");
    expect(ids).toContain("create-group-setup");
    expect(ids).toContain("session-types");
    expect(ids).toContain("recording-games");
    expect(ids).toContain("player-profile");
    expect(ids).toContain("training-hub");
    expect(ids).toContain("tour-complete");

    const sessionStep = ONBOARDING_STEPS.find((s) => s.id === "session-types");
    expect(sessionStep?.details?.map((d) => d.label)).toEqual(["Normal Session", "Open Play"]);

    const recordStep = ONBOARDING_STEPS.find((s) => s.id === "recording-games");
    expect(recordStep?.details?.map((d) => d.label)).toEqual(["Normal Session", "Open Play"]);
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

  it("centers the popover cleanly when no target element is present", () => {
    const layout = computeTourPopoverLayout(
      null,
      { width: 360, height: 240 },
      { width: 1280, height: 800 },
    );

    expect(layout.placement).toBe("center");
    expect(layout.left).toBe(460);
    expect(layout.top).toBeGreaterThanOrEqual(72);
    expect(layout.top + 240).toBeLessThanOrEqual(800 - 16);
  });

  it("anchors below a target near the top and flips above a target near the bottom on mobile", () => {
    const mobileViewport = { width: 375, height: 667 };

    const topTargetLayout = computeTourPopoverLayout(
      { left: 16, top: 80, width: 343, height: 44, right: 359, bottom: 124 },
      { width: 351, height: 220 },
      mobileViewport,
    );
    expect(topTargetLayout.placement).toBe("bottom");
    expect(topTargetLayout.left).toBeGreaterThanOrEqual(12);
    expect(topTargetLayout.left + topTargetLayout.width).toBeLessThanOrEqual(375 - 12);
    expect(topTargetLayout.top).toBe(138);

    const bottomTargetLayout = computeTourPopoverLayout(
      { left: 20, top: 560, width: 100, height: 44, right: 120, bottom: 604 },
      { width: 351, height: 220 },
      mobileViewport,
    );
    expect(bottomTargetLayout.placement).toBe("top");
    expect(bottomTargetLayout.top).toBeGreaterThanOrEqual(60);
    expect(bottomTargetLayout.top + 220).toBeLessThanOrEqual(560);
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
