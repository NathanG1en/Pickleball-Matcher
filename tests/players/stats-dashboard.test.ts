import { describe, expect, it } from "vitest";
import { computePersonalStatsDashboard } from "@/lib/players/stats-dashboard";
import type { PlayerRecapMatch, PlayerSessionHistoryRecord } from "@/lib/domain/types";

function makeMatch(
  matchId: string,
  completedAt: string,
  team1Score: number,
  team2Score: number,
  partner = { id: "acc-alex", username: "alex", name: "Alex" },
): PlayerRecapMatch {
  return {
    matchId,
    sessionId: "ses-1",
    groupId: "grp-1",
    groupName: "Club",
    completedAt: new Date(completedAt),
    rated: true,
    playerTeam: 1,
    team1Score,
    team2Score,
    ratingBefore: 1000,
    ratingAfter: 1010,
    participants: [
      { playerId: "p-self", accountId: "acc-self", name: "Self", username: "self", avatarColor: null, avatarIcon: null, team: 1, ratingBefore: 1000, ratingAfter: 1010 },
      { playerId: "p-ally", accountId: partner.id, name: partner.name, username: partner.username, avatarColor: null, avatarIcon: null, team: 1, ratingBefore: 1000, ratingAfter: 1010 },
      { playerId: "p-o1", accountId: "acc-o1", name: "Opp 1", username: "opp1", avatarColor: null, avatarIcon: null, team: 2, ratingBefore: 1000, ratingAfter: 990 },
      { playerId: "p-o2", accountId: "acc-o2", name: "Opp 2", username: "opp2", avatarColor: null, avatarIcon: null, team: 2, ratingBefore: 1000, ratingAfter: 990 },
    ],
  };
}

describe("computePersonalStatsDashboard", () => {
  const now = new Date("2026-04-20T12:00:00Z");

  it("slices metrics across 7d, 30d, 90d, and all time with period-over-period trends and partner records", () => {
    const history: PlayerSessionHistoryRecord[] = [
      // > 90 days ago (All time only)
      { sessionId: "s-old", groupId: "g1", groupName: "Club", startedAt: new Date("2025-11-01T12:00:00Z"), wins: 1, losses: 0, rating: 1020 },
      // 10 days ago (prior 7d window, inside 30d)
      { sessionId: "s-prev7", groupId: "g1", groupName: "Club", startedAt: new Date("2026-04-10T12:00:00Z"), wins: 0, losses: 1, rating: 1000 },
      // 2 days ago (current 7d window)
      { sessionId: "s-now", groupId: "g1", groupName: "Club", startedAt: new Date("2026-04-18T12:00:00Z"), wins: 2, losses: 0, rating: 1060 },
    ];

    const matches: PlayerRecapMatch[] = [
      makeMatch("m-old", "2025-11-01T12:30:00Z", 11, 5, { id: "acc-old", username: "oldpal", name: "Old Pal" }),
      makeMatch("m-prev7", "2026-04-10T12:30:00Z", 9, 11, { id: "acc-sam", username: "sam", name: "Sam" }),
      makeMatch("m-7a", "2026-04-18T12:15:00Z", 11, 9, { id: "acc-alex", username: "alex", name: "Alex" }),
      makeMatch("m-7b", "2026-04-18T12:45:00Z", 11, 0, { id: "acc-alex", username: "alex", name: "Alex" }),
    ];

    const dashboard = computePersonalStatsDashboard({
      accountId: "acc-self",
      history,
      matches,
      startingRating: 1000,
      now,
    });

    expect(dashboard.defaultRange).toBe("30d");

    // 7D: 2W-0L (100% win rate), prior 7d was 0W-1L (0% win rate) -> +100% trend
    const r7 = dashboard.ranges["7d"];
    expect(r7.gamesPlayed).toBe(2);
    expect(r7.winRate).toBe(100);
    expect(r7.winRateTrend).toBe(100);
    expect(r7.avgMargin).toBe(6.5); // (+2 + +11) / 2
    expect(r7.avgMarginTrend).toBe(8.5); // 6.5 - (-2)
    expect(r7.clutchWins).toBe(1);
    expect(r7.picklesDealt).toBe(1);
    expect(r7.partnerRecords).toHaveLength(1);
    expect(r7.partnerRecords[0]?.username).toBe("alex");

    // 30D: 2W-1L (66.7%), both Alex and Sam in partner records
    const r30 = dashboard.ranges["30d"];
    expect(r30.gamesPlayed).toBe(3);
    expect(r30.winRate).toBe(66.7);
    expect(r30.partnerRecords.map((p) => p.username)).toEqual(["alex", "sam"]);

    // All Time: 3W-1L (75%), includes 2025 match & partner
    const rAll = dashboard.ranges.all;
    expect(rAll.gamesPlayed).toBe(4);
    expect(rAll.winRate).toBe(75);
    expect(rAll.winRateTrend).toBeNull();
    expect(rAll.partnerRecords.map((p) => p.username)).toContain("oldpal");
  });

  it("defaults to all when no games were played in the last 90 days", () => {
    const dashboard = computePersonalStatsDashboard({
      accountId: "acc-self",
      history: [],
      matches: [],
      startingRating: 1000,
      now,
    });
    expect(dashboard.defaultRange).toBe("all");
    expect(dashboard.ranges.all.gamesPlayed).toBe(0);
  });
});
