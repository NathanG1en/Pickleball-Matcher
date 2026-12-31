import React from "react";
import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { PastSessionsList, type PastSessionData } from "@/components/groups/past-sessions-list";

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: vi.fn(),
    replace: vi.fn(),
    refresh: vi.fn(),
  }),
}));

vi.mock("@/app/actions/sessions", () => ({
  deleteSessionAction: vi.fn(async () => ({ ok: true, data: undefined })),
  duplicateSessionAction: vi.fn(async () => ({ ok: true, data: { id: "ses_dup" } })),
}));

describe("PastSessionsList Component", () => {
  const groupId = "grp_test";

  const sampleSession: PastSessionData = {
    id: "ses_completed_1",
    courtCount: 2,
    currentRoundNumber: 2,
    status: "completed",
    startedAt: "2026-10-10T14:00:00.000Z",
    endedAt: "2026-10-10T15:30:00.000Z",
    totalGames: 4,
    rounds: [
      {
        id: "rnd_1",
        roundNumber: 1,
        status: "completed",
        sittingNames: ["Charlie"],
        matches: [
          {
            id: "m_1",
            courtNumber: 1,
            team1Names: ["Alice", "Bob"],
            team2Names: ["Dave", "Eve"],
            team1Score: 11,
            team2Score: 9,
            status: "completed",
          },
          {
            id: "m_2",
            courtNumber: 2,
            team1Names: ["Frank", "Grace"],
            team2Names: ["Hank", "Ivy"],
            team1Score: 7,
            team2Score: 11,
            status: "completed",
          },
        ],
      },
      {
        id: "rnd_2",
        roundNumber: 2,
        status: "completed",
        sittingNames: [],
        matches: [
          {
            id: "m_3",
            courtNumber: 1,
            team1Names: ["Alice", "Dave"],
            team2Names: ["Bob", "Eve"],
            team1Score: 11,
            team2Score: 8,
            status: "completed",
          },
          {
            id: "m_4",
            courtNumber: 2,
            team1Names: ["Charlie", "Frank"],
            team2Names: ["Grace", "Hank"],
            team1Score: 5,
            team2Score: 11,
            status: "completed",
          },
        ],
      },
    ],
  };

  it("renders empty state when there are no past sessions", () => {
    const html = renderToStaticMarkup(<PastSessionsList groupId={groupId} sessions={[]} />);
    expect(html).toContain("No sessions played yet.");
  });

  it("collapses past 4 sessions and renders View all toggle", () => {
    const fiveSessions: PastSessionData[] = Array.from({ length: 5 }, (_, idx) => ({
      ...sampleSession,
      id: `ses_${idx + 1}`,
      name: `Session ${idx + 1}`,
    }));
    const html = renderToStaticMarkup(<PastSessionsList groupId={groupId} sessions={fiveSessions} />);
    expect(html).toContain("Session 1");
    expect(html).toContain("Session 4");
    expect(html).not.toContain("Session 5");
    expect(html).toContain("View all 5 sessions");
  });

  it("renders past session item with player count and game count, Summary button, and no inline expand dropdown", () => {
    const html = renderToStaticMarkup(<PastSessionsList groupId={groupId} sessions={[sampleSession]} />);

    expect(html).toContain("9 players · 4 games");
    expect(html).not.toContain("2 courts");
    expect(html).not.toContain("2 rounds");
    expect(html).not.toContain("Completed");
    expect(html).not.toContain('aria-label="Session options"');
    expect(html).not.toContain('data-testid="expand-session-arrow-ses_completed_1"');
    expect(html).toContain('data-testid="open-session-summary-ses_completed_1"');
    expect(html).toContain("Summary →");
  });

  it("renders compact session options button for hosts/organizers to the right of Summary button", () => {
    const html = renderToStaticMarkup(
      <PastSessionsList groupId={groupId} sessions={[sampleSession]} isOrganizer={true} />
    );

    expect(html).toContain("···");
    expect(html).toContain('aria-label="Session options"');
    expect(html).toContain('data-testid="session-options-menu-button-ses_completed_1"');
    expect(html).toContain("h-8 w-8");
    expect(html).not.toContain("Completed");

    const summaryIndex = html.indexOf('data-testid="open-session-summary-ses_completed_1"');
    const optionsIndex = html.indexOf('data-testid="session-options-menu-button-ses_completed_1"');
    expect(summaryIndex).toBeGreaterThan(-1);
    expect(optionsIndex).toBeGreaterThan(-1);
    expect(optionsIndex).toBeGreaterThan(summaryIndex);
  });

  it("renders custom session name with player count and game count", () => {
    const namedSession: PastSessionData = {
      ...sampleSession,
      id: "ses_named_1",
      name: "Championship Finals",
    };
    const html = renderToStaticMarkup(
      <PastSessionsList groupId={groupId} sessions={[namedSession]} isOrganizer={true} />
    );

    expect(html).toContain("Championship Finals");
    expect(html).toContain('aria-label="Championship Finals · Oct 10, 2026"');
    expect(html).toContain("9 players · 4 games");
  });
});
