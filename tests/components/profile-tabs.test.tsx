import React from "react";
import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { ProfileTabs } from "@/components/players/profile-tabs";
import { parseProfileTab } from "@/lib/players/profile-tab";
import { PersonalStatsDashboard } from "@/components/players/personal-stats-dashboard";
import { computePersonalStatsDashboard } from "@/lib/players/stats-dashboard";
import {
  ActivityCadenceCard,
  GameBreakdownCard,
  PartnersInsightsSection,
  RecentFormCard,
} from "@/components/players/profile-insights-cards";

describe("ProfileTabs & Insight Cards", () => {
  it("parses valid tab params and defaults unknown values to overview", () => {
    expect(parseProfileTab("overview")).toBe("overview");
    expect(parseProfileTab("insights")).toBe("insights");
    expect(parseProfileTab("partners")).toBe("partners");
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
        partnersContent={<div>Partners Body</div>}
        activityContent={<div>Activity Body</div>}
      />,
    );

    expect(html).toContain('id="profile-tab-insights"');
    expect(html).toContain('aria-selected="true" aria-controls="profile-panel-insights"');
    expect(html).toContain('id="profile-panel-insights" role="tabpanel" aria-labelledby="profile-tab-insights" class="block');
    expect(html).toContain('id="profile-panel-overview" role="tabpanel" aria-labelledby="profile-tab-overview" class="hidden"');
  });

  it("renders RecentFormCard, GameBreakdownCard, PartnersInsightsSection, and ActivityCadenceCard without static dropshadows", () => {
    const formHtml = renderToStaticMarkup(
      <RecentFormCard
        form={{
          results: ["W", "W", "L"],
          currentStreak: { type: "L", count: 1 },
          longestWinStreak: 2,
          ratingDelta30dDupr: 0.045,
        }}
      />,
    );
    expect(formHtml).toContain("Recent Form");
    expect(formHtml).toContain("1L Streak");
    expect(formHtml).toContain("30d +0.045");
    expect(formHtml).not.toContain("shadow-[");

    const breakdownHtml = renderToStaticMarkup(
      <GameBreakdownCard
        breakdown={{
          totalMatches: 12,
          clutchWins: 3,
          clutchLosses: 1,
          clutchWinRate: 75,
          avgPointDiff: 2.3,
          picklesDealt: 2,
          picklesReceived: 0,
          mostGamesInDay: 5,
        }}
        milestones={{
          peakDupr: 4.125,
          peakDate: new Date("2026-04-01T00:00:00Z"),
          bestSessionGainDupr: 0.112,
          bestSessionDate: new Date("2026-04-01T00:00:00Z"),
        }}
        longestWinStreak={4}
      />,
    );
    expect(breakdownHtml).toContain("75%");
    expect(breakdownHtml).toContain("+2.3");
    expect(breakdownHtml).toContain("4.125");
    expect(breakdownHtml).toContain("+0.112");
    expect(breakdownHtml).not.toContain("shadow-[");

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
    expect(cadenceHtml).toContain("3w");
    expect(cadenceHtml).toContain("Regular: 6 (66.7% W)");
    expect(cadenceHtml).toContain("Open Play: 2 (60% W)");
    expect(cadenceHtml).not.toContain("shadow-[");
  });

  it("renders PersonalStatsDashboard with 7D/30D/90D/All switcher", () => {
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
    expect(html).toContain("Stats Dashboard");
    expect(html).toContain('data-testid="stats-range-7d"');
    expect(html).toContain('data-testid="stats-range-30d"');
    expect(html).toContain('data-testid="stats-range-90d"');
    expect(html).toContain('data-testid="stats-range-all"');
    expect(html).toContain("75%");
    expect(html).toContain("3W–1L");
  });
});
