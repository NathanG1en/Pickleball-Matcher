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
  it("runs the group walkthrough in the /tutorial sandbox with exact copy and placement", () => {
    const ids = ONBOARDING_STEPS.map((s) => s.id);
    // Removed private-groups step; starts with search, filter, join, open, group tabs, live session
    expect(ids.slice(0, 6)).toEqual([
      "find-groups-search",
      "groups-filter",
      "join-group-action",
      "open-group-card",
      "explore-group-tabs",
      "explore-group-live",
    ]);

    const filterStep = ONBOARDING_STEPS.find((s) => s.id === "groups-filter");
    expect(filterStep?.description).toBe("View your groups.");
    expect(filterStep?.sandboxView).toBe("groups");

    const joinStep = ONBOARDING_STEPS.find((s) => s.id === "join-group-action");
    expect(joinStep?.description).toBe("Join a group.");
    expect(joinStep?.targetSelectors).toEqual(['[data-tour="join-group-btn"]']);
    expect(joinStep?.preferredPlacement).toBe("top");

    const openStep = ONBOARDING_STEPS.find((s) => s.id === "open-group-card");
    expect(openStep?.targetSelectors).toEqual(['[data-tour="group-card"]']);
    expect(openStep?.preferredPlacement).toBe("bottom");

    const tabsStep = ONBOARDING_STEPS.find((s) => s.id === "explore-group-tabs");
    expect(tabsStep?.sandboxView).toBe("group-dashboard");
    expect(tabsStep?.targetSelectors).toEqual(['[data-tour="group-tabs"]']);

    const liveStep = ONBOARDING_STEPS.find((s) => s.id === "explore-group-live");
    expect(liveStep?.sandboxView).toBe("group-dashboard");
    expect(liveStep?.targetSelectors).toEqual(['[data-tour="active-session-card"]']);

    // Covers create group → host group dashboard → session format picker → Normal & Open Play scoring
    expect(ids.slice(6, 13)).toEqual([
      "create-group-trigger",
      "create-group-setup",
      "host-start-session",
      "session-type-normal",
      "record-normal-games",
      "session-type-open-play",
      "record-open-play-games",
    ]);

    const hostStep = ONBOARDING_STEPS.find((s) => s.id === "host-start-session");
    expect(hostStep?.sandboxView).toBe("host-dashboard");
    expect(hostStep?.targetSelectors).toEqual(['[data-tour="start-session-btn"]']);

    const normalPickerStep = ONBOARDING_STEPS.find((s) => s.id === "session-type-normal");
    expect(normalPickerStep?.sandboxView).toBe("host-session-picker");

    const openPlayPickerStep = ONBOARDING_STEPS.find((s) => s.id === "session-type-open-play");
    expect(openPlayPickerStep?.sandboxView).toBe("host-session-picker");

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

  it("auto-starts on /tutorial without hijacking real app routes", () => {
    expect(shouldAutoStartOnboarding("/tutorial")).toBe(true);

    expect(shouldAutoStartOnboarding("/players/groups")).toBe(false);
    expect(shouldAutoStartOnboarding("/")).toBe(false);
    expect(shouldAutoStartOnboarding("/setup")).toBe(false);
    expect(shouldAutoStartOnboarding("/players")).toBe(false);
    expect(shouldAutoStartOnboarding("/training")).toBe(false);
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
