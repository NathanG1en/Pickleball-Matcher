import React from "react";
import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { DrillLibrary } from "@/components/training/drill-library";
import type { ChallengeTemplateRecord } from "@/lib/domain/types";

let currentParams = new URLSearchParams();
vi.mock("next/navigation", () => ({
  useSearchParams: () => currentParams,
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}));
vi.mock("@/app/actions/training", () => ({
  recordTrainingResultAction: vi.fn(),
  deleteTrainingResultAction: vi.fn(),
  addDrillToPersonalPlanAction: vi.fn(),
  removeDrillFromPersonalPlanAction: vi.fn(),
}));

function drill(
  id: string,
  skillCategory: ChallengeTemplateRecord["skillCategory"],
  participantFormat: ChallengeTemplateRecord["participantFormat"] = "individual",
  skillLevels: ChallengeTemplateRecord["skillLevels"] = ["beginner", "intermediate", "advanced"],
): ChallengeTemplateRecord {
  return {
    id,
    scope: "system",
    slug: id,
    title: `Drill ${id}`,
    description: `Description for ${id}`,
    instructions: "do it",
    skillCategory,
    skillLevels,
    participantFormat,
    trackingFormat: "highest_score",
    scoreUnit: "reps",
    higherIsBetter: true,
    isActive: true,
    createdAt: new Date("2026-01-01"),
    updatedAt: new Date("2026-01-01"),
  };
}

const categories = [
  { key: "all", label: "All Drills" },
  { key: "dinking", label: "Dinking" },
  { key: "serving", label: "Serving" },
  { key: "strategy", label: "Strategy" },
];
const items = [
  { challenge: drill("d1", "dinking", "individual", ["beginner"]) },
  { challenge: drill("s1", "serving", "partner", ["intermediate", "advanced"]) },
];

function render(query: string, initialOpenFilters?: boolean) {
  currentParams = new URLSearchParams(query);
  return renderToStaticMarkup(
    <DrillLibrary
      categories={categories}
      items={items}
      scopeLabel="the drill library"
      initialOpenFilters={initialOpenFilters}
    />
  );
}

describe("DrillLibrary", () => {
  it("renders filter button and collapses filter panel by default when no filters are set", () => {
    const html = render("");
    expect(html).toContain('data-testid="drill-filter-btn"');
    expect(html).toContain('aria-expanded="false"');
    expect(html).not.toContain('data-testid="drill-filter-panel"');
  });

  it("renders filter pills as pressed/unpressed buttons when filter panel is open", () => {
    const html = render("", true);
    expect(html).toContain('data-testid="drill-filter-panel"');
    expect(html).toContain("filter-panel-pop");
    expect(html).toMatch(/<button[^>]*aria-pressed="true"[^>]*>All Drills<\/button>/);
    expect(html).toMatch(/<button[^>]*aria-pressed="false"[^>]*>Dinking<\/button>/);
    expect(html).not.toContain('href="/training?category=');
  });

  it("renders search bar, skill level filters, and format filters when open", () => {
    const html = render("", true);
    expect(html).toContain('data-testid="drill-search-input"');
    expect(html).toContain('placeholder="Search drills by name, skill, or level..."');
    expect(html).toContain('data-testid="drill-level-filters"');
    expect(html).toContain("All Levels");
    expect(html).toContain("Beginner");
    expect(html).toContain("Intermediate");
    expect(html).toContain("Advanced");
    expect(html).toContain('data-testid="drill-format-filters"');
    expect(html).toContain("All Formats");
    expect(html).toContain("Solo");
    expect(html).toContain("Partner");
    expect(html).toContain("Group");
    expect(html).toContain('data-testid="drill-skill-level-d1"');
    expect(html).toContain('data-testid="drill-skill-level-s1"');
    expect(html).toContain("3.0–4.0");
    expect(html).toMatch(/Showing\s*<strong[^>]*>2<\/strong>\s*of\s*<strong[^>]*>2<\/strong>\s*drills/);
  });

  it("filters drills by skill level in URL and automatically opens filter panel", () => {
    const html = render("level=beginner");
    expect(html).toContain('data-testid="drill-filter-panel"');
    expect(html).toMatch(/<div hidden=""[^>]*><div data-testid="challenge-card-s1"/);
    expect(html).not.toMatch(/<div hidden=""[^>]*><div data-testid="challenge-card-d1"/);
    expect(html).toMatch(/Showing\s*<strong[^>]*>1<\/strong>\s*of\s*<strong[^>]*>2<\/strong>\s*drills/);
    expect(html).toContain('data-testid="active-filter-indicator"');
  });

  it("searches drills by skill level query in URL", () => {
    const html = render("q=advanced");
    expect(html).toMatch(/<div hidden=""[^>]*><div data-testid="challenge-card-d1"/);
    expect(html).not.toMatch(/<div hidden=""[^>]*><div data-testid="challenge-card-s1"/);
    expect(html).toMatch(/Showing\s*<strong[^>]*>1<\/strong>\s*of\s*<strong[^>]*>2<\/strong>\s*drills/);
  });

  it("filters drills by search query in URL", () => {
    const html = render("q=serving");
    expect(html).toContain('data-testid="challenge-card-s1"');
    expect(html).toMatch(/<div hidden=""[^>]*><div data-testid="challenge-card-d1"/);
    expect(html).not.toMatch(/<div hidden=""[^>]*><div data-testid="challenge-card-s1"/);
    expect(html).toMatch(/Showing\s*<strong[^>]*>1<\/strong>\s*of\s*<strong[^>]*>2<\/strong>\s*drills/);
    expect(html).toContain('data-testid="clear-all-drill-filters"');
  });

  it("filters drills by participant format in URL and automatically opens filter panel", () => {
    const html = render("format=partner");
    // s1 is partner; d1 is individual
    expect(html).toContain('data-testid="drill-filter-panel"');
    expect(html).toMatch(/<div hidden=""[^>]*><div data-testid="challenge-card-d1"/);
    expect(html).not.toMatch(/<div hidden=""[^>]*><div data-testid="challenge-card-s1"/);
    expect(html).toMatch(/Showing\s*<strong[^>]*>1<\/strong>\s*of\s*<strong[^>]*>2<\/strong>\s*drills/);
    expect(html).toContain('data-testid="active-filter-indicator"');
  });

  it("keeps every card mounted and hides the ones outside the active category", () => {
    const html = render("category=serving");
    expect(html).toContain('data-testid="drill-filter-panel"');
    expect(html).toContain('data-testid="challenge-card-d1"');
    expect(html).toContain('data-testid="challenge-card-s1"');
    // The dinking card's wrapper is hidden; the serving card's is not.
    expect(html).toMatch(/<div hidden=""[^>]*><div data-testid="challenge-card-d1"/);
    expect(html).not.toMatch(/<div hidden=""[^>]*><div data-testid="challenge-card-s1"/);
    expect(html).toMatch(/<button[^>]*aria-pressed="true"[^>]*>Serving<\/button>/);
  });

  it("shows an empty state with a reset button when nothing matches", () => {
    const html = render("category=strategy");
    expect(html).toContain("No Strategy drills in the drill library.");
    expect(html).toMatch(/<button[^>]*>All Drills<\/button>/);
  });

  it("shows an empty state mentioning search query when search has no matches", () => {
    const html = render("q=nonexistent");
    expect(html).toContain("nonexistent");
    expect(html).toContain("the drill library");
    expect(html).toMatch(/<button[^>]*>All Drills<\/button>/);
  });

  it("turns card category badges into in-place filter buttons and opens filter panel", () => {
    const html = render("category=dinking");
    expect(html).toContain('data-testid="drill-filter-panel"');
    expect(html).toMatch(/<button[^>]*aria-pressed="true"[^>]*title="Clear category filter"[^>]*>Dinking<\/button>/);
  });
});
