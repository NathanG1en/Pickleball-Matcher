import React from "react";
import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { ProfileTabs } from "@/components/players/profile-tabs";
import { parseProfileTab } from "@/lib/players/profile-tab";
import { PersonalStatsDashboard } from "@/components/players/personal-stats-dashboard";
import { computePersonalStatsDashboard } from "@/lib/players/stats-dashboard";
import {
  ActivityCadenceCard,
  PartnersInsightsSection,
} from "@/components/players/profile-insights-cards";

describe("ProfileTabs & Insight Cards", () => {
  it("parses valid tab params and defaults unknown values to overview", () => {
    expect(parseProfileTab("overview")).toBe("overview");
    expect(parseProfileTab("insights")).toBe("insights");
    expect(parseProfileTab("matchups")).toBe("matchups");
    expect(parseProfileTab("partners")).toBe("matchups");
    expect(parseProfileTab("activity")).toBe("activity");
    expect(parseProfileTab("unknown")).toBe("overview");
    expect(parseProfileTab(undefined)).toBe("overview");
  });

  it("renders all four tabs with the requested default tab active", () => {
    const html = renderToStaticMarkup(
      <ProfileTabs
        defaultTab="insights"
        overviewContent={<div>Overview Body</div>}
        insightsContent={<div>Insights Body</div>}
        matchupsContent={<div>Matchups Body</div>}
        activityContent={<div>Activity Body</div>}
      />,
    );

    expect(html).toContain(">Matchups<");
    expect(html).toContain('id="profile-tab-insights"');
    expect(html).toContain('aria-selected="true" aria-controls="profile-panel-insights"');
    expect(html).toContain('id="profile-panel-insights" role="tabpanel" aria-labelledby="profile-tab-insights" class="block');
    expect(html).toContain('id="profile-panel-overview" role="tabpanel" aria-labelledby="profile-tab-overview" class="hidden"');
  });

  it("renders PartnersInsightsSection and ActivityCadenceCard without static dropshadows", () => {
    const partnersHtml = renderToStaticMarkup(
      <PartnersInsightsSection
        topChemistryPartners={[
          { accountId: "a1", username: "alex", name: "Alex", matchesPlayed: 6, wins: 5, winRate: 83.3, synergyScore: 0.14 },
        ]}
        mostPlayedPartners={[
          { accountId: "a1", username: "alex", name: "Alex", matchesPlayed: 6, wins: 5, winRate: 83.3, synergyScore: 0.14 },
        ]}
        rivals={{
          toughest: { accountId: "r1", username: "taylor", name: "Taylor", matchesPlayed: 4, wins: 1, losses: 3, winRate: 25 },
          favorite: { accountId: "r2", username: "sam", name: "Sam", matchesPlayed: 3, wins: 3, losses: 0, winRate: 100 },
        }}
      />,
    );
    expect(partnersHtml).toContain("Top Chemistry Partners");
    expect(partnersHtml).toContain("Most Played With");
    expect(partnersHtml).toContain("Head-to-Head Rivals");
    expect(partnersHtml).toContain("Best Matchup");
    expect(partnersHtml).not.toContain("Favorite Matchup");
    expect(partnersHtml).toContain("@taylor");
    expect(partnersHtml).toContain("@sam");

    const cadenceHtml = renderToStaticMarkup(
      <ActivityCadenceCard
        cadence={{
          sessionsThisMonth: 4,
          activeWeekStreak: 3,
          avgGamesPerSession: 5.5,
          regular: { sessions: 6, wins: 20, losses: 10, winRate: 66.7 },
          openPlay: { sessions: 2, wins: 6, losses: 4, winRate: 60 },
        }}
      />,
    );
    expect(cadenceHtml).toContain("Sessions This Month");
    expect(cadenceHtml).toContain("3wks");
    expect(cadenceHtml).toContain("5.5");
    expect(cadenceHtml).not.toContain("Regular:");
    expect(cadenceHtml).not.toContain("Open Play:");
    expect(cadenceHtml).not.toContain("shadow-[");
  });

  it("renders PersonalStatsDashboard with shared W/M/3M/All SegmentedTabs switcher", () => {
    const data = computePersonalStatsDashboard({
      accountId: "acc-self",
      history: [
        { sessionId: "s1", groupId: "g1", groupName: "Club", startedAt: new Date("2026-04-18T10:00:00Z"), wins: 3, losses: 1, rating: 1040 },
      ],
      matches: [],
      startingRating: 1000,
      now: new Date("2026-04-20T12:00:00Z"),
    });

    const html = renderToStaticMarkup(<PersonalStatsDashboard data={data} />);
    expect(html).toContain(">Stats<");
    expect(html).toContain('data-testid="stats-range-7d"');
    expect(html).toContain('data-testid="stats-range-30d"');
    expect(html).toContain('data-testid="stats-range-90d"');
    expect(html).toContain('data-testid="stats-range-all"');
    expect(html).toContain(">W<");
    expect(html).toContain(">M<");
    expect(html).toContain(">3M<");
    expect(html).toContain(">All<");
    expect(html).toContain("75%");
    expect(html).toContain("3W–1L");
  });
});
