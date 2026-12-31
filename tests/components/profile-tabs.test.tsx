import React from "react";
import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { ProfileTabs } from "@/components/players/profile-tabs";
import { parseProfileTab } from "@/lib/players/profile-tab";
import { PersonalStatsDashboard } from "@/components/players/personal-stats-dashboard";
import { RecentResultsCard } from "@/components/players/recent-results-card";
import { computePersonalStatsDashboard } from "@/lib/players/stats-dashboard";
import { PartnersInsightsSection } from "@/components/players/profile-insights-cards";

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

    // Verify tab order: Overview -> Activity -> Insights -> Matchups
    const overviewIdx = html.indexOf('id="profile-tab-overview"');
    const activityIdx = html.indexOf('id="profile-tab-activity"');
    const insightsIdx = html.indexOf('id="profile-tab-insights"');
    const matchupsIdx = html.indexOf('id="profile-tab-matchups"');
    expect(overviewIdx).toBeGreaterThan(-1);
    expect(activityIdx).toBeGreaterThan(overviewIdx);
    expect(insightsIdx).toBeGreaterThan(activityIdx);
    expect(matchupsIdx).toBeGreaterThan(insightsIdx);
  });

  it("renders PartnersInsightsSection without static dropshadows", () => {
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
    expect(partnersHtml).toContain("Top Partners");
    expect(partnersHtml).not.toContain("Top Chemistry Partners");
    expect(partnersHtml).not.toContain("+14%");
    expect(partnersHtml).toContain("Most Played With");
    expect(partnersHtml).toContain("Head-to-Head Rivals");
    expect(partnersHtml).toContain("Best Matchup");
    expect(partnersHtml).not.toContain("Favorite Matchup");
    expect(partnersHtml).toContain("@taylor");
    expect(partnersHtml).toContain("@sam");
    expect(partnersHtml).toContain("lg:grid-cols-12");
    expect(partnersHtml).toContain("lg:col-span-6");
    expect(partnersHtml).toContain("lg:grid-cols-2");
    expect(partnersHtml).not.toContain("shadow-[");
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
    expect(html).toContain("Avg Opp Rating");
    expect(html).toContain("Avg Point Diff");
    expect(html).toContain("vs. Stronger Opponents");
    expect(html).toContain("Close Games (±2 pts)");
    expect(html).toContain("Play Streak");
    expect(html).toContain("font-display");
    expect(html).not.toContain("vs. prior");
    expect(html).not.toContain("percentage points");
    expect(html).not.toContain("Clutch");
    expect(html).not.toContain("Pickles");
    expect(html).not.toContain("Recent Form");
  });

  it("renders RecentResultsCard with game scores, opponents, partner, and collapses past 4 games", () => {
    const html = renderToStaticMarkup(
      <RecentResultsCard
        games={[
          {
            matchId: "m1",
            completedAt: new Date("2026-04-18T12:45:00Z"),
            won: true,
            ownScore: 11,
            oppScore: 7,
            opponents: ["Taylor", "Sam"],
            partner: "Alex",
          },
          {
            matchId: "m2",
            completedAt: new Date("2026-04-17T12:00:00Z"),
            won: false,
            ownScore: 9,
            oppScore: 11,
            opponents: ["Jordan", "Casey"],
            partner: null,
          },
          {
            matchId: "m3",
            completedAt: new Date("2026-04-16T12:00:00Z"),
            won: true,
            ownScore: 11,
            oppScore: 6,
            opponents: ["Pat", "Morgan"],
            partner: "Alex",
          },
          {
            matchId: "m4",
            completedAt: new Date("2026-04-15T12:00:00Z"),
            won: true,
            ownScore: 11,
            oppScore: 8,
            opponents: ["Riley", "Quinn"],
            partner: "Alex",
          },
          {
            matchId: "m5",
            completedAt: new Date("2026-04-14T12:00:00Z"),
            won: false,
            ownScore: 8,
            oppScore: 11,
            opponents: ["Hidden Opp", "Other Opp"],
            partner: "Sam",
          },
        ]}
      />,
    );

    expect(html).toContain(">Recent Results<");
    expect(html).not.toContain("Last 5");
    expect(html).toContain("vs. Taylor &amp; Sam");
    expect(html).toContain("w/ Alex · Apr 18");
    expect(html).toContain("11–7");
    expect(html).toContain("vs. Jordan &amp; Casey");
    expect(html).toContain("9–11");
    expect(html).not.toContain("Hidden Opp");
    expect(html).toContain("Show all (5)");
    expect(html).not.toContain("shadow-[");
  });
});
