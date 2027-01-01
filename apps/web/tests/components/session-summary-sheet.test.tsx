import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { SessionSummarySheet } from "@/components/groups/session-summary-sheet";
import type { PastSessionData } from "@/components/groups/past-sessions-list";

const sampleSession: PastSessionData = {
  id: "ses_1",
  courtCount: 2,
  currentRoundNumber: 2,
  status: "completed",
  startedAt: "2026-11-22T15:00:00.000Z",
  endedAt: "2026-11-22T17:30:00.000Z",
  totalGames: 2,
  type: "regular",
  name: "Sunday Morning Open Play",
  rounds: [
    {
      id: "rnd_1",
      roundNumber: 1,
      status: "completed",
      sittingNames: [],
      matches: [
        {
          id: "m_1",
          courtNumber: 1,
          team1Names: ["Tyler C.", "Maya K."],
          team2Names: ["Devon J.", "Sofia R."],
          team1PlayerIds: ["p1", "p2"],
          team2PlayerIds: ["p3", "p4"],
          team1Score: 11,
          team2Score: 9,
          status: "completed",
        },
        {
          id: "m_2",
          courtNumber: 2,
          team1Names: ["Tyler C.", "Maya K."],
          team2Names: ["Nina P.", "Alex M."],
          team1PlayerIds: ["p1", "p2"],
          team2PlayerIds: ["p5", "p6"],
          team1Score: 11,
          team2Score: 4,
          status: "completed",
        },
      ],
    },
  ],
};

describe("SessionSummarySheet", () => {
  it("renders nothing when closed", () => {
    const html = renderToStaticMarkup(
      <SessionSummarySheet
        isOpen={false}
        onClose={vi.fn()}
        groupId="g_1"
        session={sampleSession}
      />,
    );
    expect(html).toBe("");
  });

  it("renders player count, games, court time, Top Duo, Closest Matches, and View Full Session link when open", () => {
    const html = renderToStaticMarkup(
      <SessionSummarySheet
        isOpen={true}
        onClose={vi.fn()}
        groupId="g_1"
        session={sampleSession}
      />,
    );

    expect(html).toContain('data-testid="session-summary-sheet"');
    expect(html).toContain("Session Summary");
    expect(html).toContain("6");
    expect(html).toContain("2");
    expect(html).toContain("2.5h");
    expect(html).toContain("Top Duo");
    expect(html).toContain("Maya K. &amp; Tyler C.");
    expect(html).toContain("2W – 0L");
    expect(html).toContain("Closest Matches");
    expect(html).toContain("Tyler C. / Maya K. vs Devon J. / Sofia R.");
    expect(html).toContain("11 – 9");
    expect(html).toContain('href="/g/g_1/sessions/ses_1"');
    expect(html).toContain("Done");
  });
});

