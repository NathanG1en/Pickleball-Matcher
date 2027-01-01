import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

import { CurrentRoundView } from "@/components/rounds/current-round";
import {
  DEFAULT_UI_PREFERENCES,
  isPromptDismissed,
  mergeUiPreferences,
  parseUiPreferences,
  readLocalUiPreferences,
  writeLocalUiPreferences,
} from "@/lib/preferences/ui-preferences";

const sampleProps = {
  round: {
    id: "r1",
    roundNumber: 1,
    status: "proposed" as const,
    seed: 42,
  },
  courts: [
    {
      courtNumber: 1,
      team1: ["p1", "p2"] as const,
      team2: ["p3", "p4"] as const,
    },
  ],
  sittingPlayerIds: ["p5"],
  playerNames: {
    p1: "Alice",
    p2: "Bob",
    p3: "Charlie",
    p4: "Diana",
    p5: "Evan",
  },
  canRegenerate: true,
};

describe("CurrentRoundView Component", () => {
  it("renders large court cards and sitting players presentation", () => {
    const html = renderToStaticMarkup(<CurrentRoundView {...sampleProps} />);

    expect(html).toContain("Court 1");
    expect(html).toContain("Alice");
    expect(html).toContain("Bob");
    expect(html).toContain("Charlie");
    expect(html).toContain("Diana");
    expect(html).toContain("Sitting this round");
    expect(html).toContain("Evan");
  });

  it("renders expandable games played and rounds sat out tally within sitting section when playCountRows is provided", () => {
    const html = renderToStaticMarkup(
      <CurrentRoundView
        {...sampleProps}
        playCountRows={[
          { playerId: "p1", played: 1, sat: 0 },
          { playerId: "p5", played: 0, sat: 1 },
        ]}
      />
    );

    expect(html).toContain("Sitting this round");
    expect(html).toContain('data-testid="play-count"');
    expect(html).toContain("Games played · rounds sat out");
  });

  it("shows reshuffle only when canRegenerate is true", () => {
    const proposedHtml = renderToStaticMarkup(
      <CurrentRoundView {...sampleProps} canRegenerate={true} />
    );
    expect(proposedHtml).toContain("Reshuffle");

    const startedHtml = renderToStaticMarkup(
      <CurrentRoundView
        {...sampleProps}
        round={{ ...sampleProps.round, status: "started" }}
        canRegenerate={false}
      />
    );
    expect(startedHtml).not.toContain("Reshuffle");
  });

  it("includes start confirmation and mobile action placement", () => {
    const html = renderToStaticMarkup(<CurrentRoundView {...sampleProps} />);

    expect(html).toContain("mobile-action-bar");
    expect(html).toContain("session-fixed-action-bar");
    expect(html).toContain("Start Round");
  });

  it("renders lineup customization controls without proposal labels", () => {
    const html = renderToStaticMarkup(<CurrentRoundView {...sampleProps} />);

    expect(html).toContain("Manual Edit");
    expect(html).not.toContain("Proposal Draft");
    expect(html).not.toContain("Round Proposal");
  });

  it("renders + Add Game next to Manual Edit when onAddGame is provided", () => {
    const html = renderToStaticMarkup(
      <CurrentRoundView {...sampleProps} canManage={true} onAddGame={() => {}} />
    );

    expect(html).toContain("+ Add Game");
    expect(html).toContain("Manual Edit");
    const addGameIdx = html.indexOf("+ Add Game");
    const manualEditIdx = html.indexOf("Manual Edit");
    expect(addGameIdx).toBeGreaterThan(-1);
    expect(manualEditIdx).toBeGreaterThan(addGameIdx);
  });

  it("renders matchmaking variety controls with intuitive info trigger when canManage is true", () => {
    const html = renderToStaticMarkup(
      <CurrentRoundView {...sampleProps} canManage={true} canRegenerate={true} />
    );

    expect(html).toContain("Variety");
    expect(html).toContain("Balanced");
    expect(html).toContain("Varied");
    expect(html).toContain("Wild");
    expect(html).toContain('aria-label="What is Matchmaking Variety?"');
    expect(html).not.toContain("2v2 · Rated");
  });

  it("disables Start Round while round generation is active", () => {
    const html = renderToStaticMarkup(
      <CurrentRoundView {...sampleProps} isGeneratingRound={true} />
    );

    // The Start Round button should have the disabled attribute
    expect(html).toMatch(/<button[^>]*disabled[^>]*>[\s\S]*?Start Round[\s\S]*?<\/button>/);
  });

  it("accepts confirmMatchups prop cleanly and renders Start Round", () => {
    const html = renderToStaticMarkup(
      <CurrentRoundView {...sampleProps} confirmMatchups={true} />
    );

    expect(html).toContain("Start Round");
  });

  it("shows Serves first on one team for each proposed court", () => {
    const html = renderToStaticMarkup(<CurrentRoundView {...sampleProps} />);

    expect(html).toContain("Serves first");
    expect(html).toMatch(/data-testid="proposed-court-1-team-[12]-server"/);

    const hiddenHtml = renderToStaticMarkup(<CurrentRoundView {...sampleProps} showFirstServer={false} />);
    expect(hiddenHtml).not.toContain("Serves first");
  });

  it("persists, merges, restores, and migrates ui_preferences prompt classes cleanly", () => {
    const store = new Map<string, string>();
    const prevWindow = (globalThis as { window?: unknown }).window;
    Object.defineProperty(globalThis, "window", {
      configurable: true,
      value: {
        localStorage: {
          getItem: (key: string) => store.get(key) ?? null,
          setItem: (key: string, val: string) => store.set(key, val),
          removeItem: (key: string) => store.delete(key),
        },
      },
    });
    try {
      expect(readLocalUiPreferences()).toBeNull();

      // Legacy per-dialog key automatically migrates into the unified manual_edit class
      store.set("pickleball_skip_unlock_manual_edit", "true");
      const migrated = readLocalUiPreferences();
      expect(migrated).not.toBeNull();
      expect(isPromptDismissed(migrated!, "manual_edit")).toBe(true);

      // Merging & restoring works cleanly and deduplicates
      const dismissed = mergeUiPreferences(DEFAULT_UI_PREFERENCES, {
        dismissPrompt: "manual_edit",
        confirmMatchups: true,
      });
      expect(isPromptDismissed(dismissed, "manual_edit")).toBe(true);
      expect(dismissed.confirmMatchups).toBe(true);
      writeLocalUiPreferences(dismissed);
      expect(readLocalUiPreferences()).toEqual(dismissed);

      const restored = mergeUiPreferences(dismissed, { restorePrompt: "manual_edit" });
      expect(isPromptDismissed(restored, "manual_edit")).toBe(false);
      expect(parseUiPreferences(JSON.stringify(restored))).toEqual(restored);
      expect(parseUiPreferences("not-json")).toEqual(DEFAULT_UI_PREFERENCES);
    } finally {
      if (prevWindow === undefined) {
        delete (globalThis as { window?: unknown }).window;
      } else {
        Object.defineProperty(globalThis, "window", { configurable: true, value: prevWindow });
      }
    }
  });
});
