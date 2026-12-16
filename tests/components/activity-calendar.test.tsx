import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

import { PlayerActivityView } from "@/components/players/player-activity-view";
import { PastSessionsList, type PastSessionData } from "@/components/groups/past-sessions-list";
import type { PlayerSessionHistoryRecord } from "@/lib/domain/types";

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: vi.fn(),
    replace: vi.fn(),
    refresh: vi.fn(),
  }),
  redirect: vi.fn(),
}));

describe("Activity Calendar & List/Calendar tabs", () => {
  const sampleHistory: PlayerSessionHistoryRecord[] = [
    {
      groupId: "grp_1",
      groupName: "Thursday 4.0+",
      sessionId: "sess_1",
      sessionName: "Rainy Night",
      type: "regular",
      startedAt: new Date(2026, 11, 10, 18, 30),
      wins: 4,
      losses: 1,
      rating: 1040,
    },
  ];

  const sampleGroupSessions: PastSessionData[] = [
    {
      id: "sess_g1",
      courtCount: 2,
      currentRoundNumber: 3,
      status: "completed",
      startedAt: new Date(2026, 11, 12, 19, 0).toISOString(),
      endedAt: new Date(2026, 11, 12, 21, 0).toISOString(),
      rounds: [],
      totalGames: 6,
      name: "Saturday Showdown",
    },
  ];

  it("renders PlayerActivityView with List/Calendar segmented tabs and list view by default", () => {
    const html = renderToStaticMarkup(
      <PlayerActivityView history={sampleHistory} showSessionLinks={true} />,
    );

    expect(html).toContain('data-testid="activity-view-tabs"');
    expect(html).toContain("List");
    expect(html).toContain("Calendar");
    expect(html).toContain('data-testid="player-session-sess_1"');
    expect(html).toContain("Rainy Night");
    expect(html).toContain("Thursday 4.0+");
    expect(html).not.toContain('data-testid="player-activity-calendar"');
  });

  it("renders PlayerActivityView in Calendar mode with month grid, count bubble, and day inspector", () => {
    const html = renderToStaticMarkup(
      <PlayerActivityView
        history={sampleHistory}
        showSessionLinks={true}
        initialView="calendar"
      />,
    );

    expect(html).toContain('data-testid="player-activity-calendar"');
    expect(html).toContain("December 2026");
    expect(html).not.toContain("Selected");
    expect(html).toContain('data-testid="activity-calendar-bubble-2026-12-10"');
    expect(html).toContain('data-testid="activity-calendar-day-inspector"');
    expect(html).toContain("Rainy Night");
  });

  it("renders PastSessionsList with List/Calendar tabs and Calendar mode with Summary button", () => {
    const html = renderToStaticMarkup(
      <PastSessionsList
        groupId="grp_1"
        title="Past Sessions"
        sessions={sampleGroupSessions}
        isOrganizer={true}
        initialView="calendar"
      />,
    );

    expect(html).toContain("Past Sessions");
    expect(html).toContain('data-testid="activity-view-tabs"');
    expect(html).toContain('data-testid="group-activity-calendar"');
    expect(html).toContain("December 2026");
    expect(html).toContain('data-testid="activity-calendar-bubble-2026-12-12"');
    expect(html).toContain("Saturday Showdown");
    expect(html).toContain("Summary →");
  });
});
