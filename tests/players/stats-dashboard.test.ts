import { describe, expect, it } from "vitest";
import { computePersonalStatsDashboard } from "@/lib/players/stats-dashboard";
import type { PlayerRecapMatch, PlayerSessionHistoryRecord } from "@/lib/domain/types";

function makeMatch(
  matchId: string,
  completedAt: string,
  team1Score: number,
  team2Score: number,
  partner = { id: "acc-alex", username: "alex", name: "Alex" },
  ratings: { own?: [number, number]; opp?: [number, number] } = {},
): PlayerRecapMatch {
  const [own1, own2] = ratings.own ?? [1000, 1000];
  const [opp1, opp2] = ratings.opp ?? [1000, 1000];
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
    ratingBefore: own1,
    ratingAfter: own1 + 10,
    participants: [
      { playerId: "p-self", accountId: "acc-self", name: "Self", username: "self", avatarColor: null, avatarIcon: null, team: 1, ratingBefore: own1, ratingAfter: own1 + 10 },
      { playerId: "p-ally", accountId: partner.id, name: partner.name, username: partner.username, avatarColor: null, avatarIcon: null, team: 1, ratingBefore: own2, ratingAfter: own2 + 10 },
      { playerId: "p-o1", accountId: "acc-o1", name: "Opp 1", username: "opp1", avatarColor: null, avatarIcon: null, team: 2, ratingBefore: opp1, ratingAfter: opp1 - 10 },
      { playerId: "p-o2", accountId: "acc-o2", name: "Opp 2", username: "opp2", avatarColor: null, avatarIcon: null, team: 2, ratingBefore: opp2, ratingAfter: opp2 - 10 },
    ],
  };
}

describe("computePersonalStatsDashboard", () => {
  const now = new Date("2026-04-20T12:00:00Z");

  it("slices metrics across 7d, 30d, 90d, and all time with progress signals and trends", () => {
    const history: PlayerSessionHistoryRecord[] = [
      // > 90 days ago (All time only)
      { sessionId: "s-old", groupId: "g1", groupName: "Club", startedAt: new Date("2025-11-01T12:00:00Z"), wins: 1, losses: 0, rating: 1020 },
      // 10 days ago (prior 7d window, previous calendar week)
      { sessionId: "s-prev7", groupId: "g1", groupName: "Club", startedAt: new Date("2026-04-10T12:00:00Z"), wins: 0, losses: 1, rating: 1000 },
      // 2 days ago (current 7d window, previous calendar week — Apr 18 is Saturday, Apr 20 is Monday)
      { sessionId: "s-now", groupId: "g1", groupName: "Club", startedAt: new Date("2026-04-18T12:00:00Z"), wins: 2, losses: 0, rating: 1060 },
    ];

    const matches: PlayerRecapMatch[] = [
      makeMatch("m-old", "2025-11-01T12:30:00Z", 11, 5, { id: "acc-old", username: "oldpal", name: "Old Pal" }, { own: [1000, 1000], opp: [920, 920] }),
      // Prior 7d: opp avg 1000 (3.50 DUPR)
      makeMatch("m-prev7", "2026-04-10T12:30:00Z", 9, 11, { id: "acc-sam", username: "sam", name: "Sam" }, { own: [1000, 1000], opp: [1000, 1000] }),
      // Current 7d: m-7a is an underdog close win (own 1000 vs opp 1120 -> 3.80 DUPR)
      makeMatch("m-7a", "2026-04-18T12:15:00Z", 11, 9, { id: "acc-alex", username: "alex", name: "Alex" }, { own: [1000, 1000], opp: [1120, 1120] }),
      // Current 7d: m-7b is an even-rated win (own 1000 vs opp 1040 -> 3.60 DUPR)
      makeMatch("m-7b", "2026-04-18T12:45:00Z", 11, 4, { id: "acc-alex", username: "alex", name: "Alex" }, { own: [1000, 1000], opp: [1040, 1040] }),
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
    expect(r7.avgOpponentDupr).toBe(3.7); // avg(3.80, 3.60)
    expect(r7.avgOpponentDuprTrend).toBe(0.2); // 3.70 - 3.50
    expect(r7.avgMargin).toBe(4.5); // (+2 + +7) / 2
    expect(r7.avgMarginTrend).toBe(6.5); // 4.5 - (-2)
    expect(r7.underdogWins).toBe(2);
    expect(r7.underdogLosses).toBe(0);
    expect(r7.underdogWinRate).toBe(100);
    expect(r7.expectedWinRate).not.toBeNull();
    expect(r7.expectedWinRate!).toBeLessThan(50);
    expect(r7.winRateVsExpected).not.toBeNull();
    expect(r7.winRateVsExpected!).toBeGreaterThan(50);
    expect(r7.closeWins).toBe(1);
    expect(r7.closeLosses).toBe(0);
    expect(r7.closeWinRate).toBe(100);
    expect(r7.activeWeekStreak).toBe(2); // Apr 5-11 week + Apr 12-18 week (last week relative to Mon Apr 20)
    expect(r7.recentResults).toEqual(["W", "W"]);
    expect(r7.partnerRecords).toHaveLength(1);
    expect(r7.partnerRecords[0]?.username).toBe("alex");

    // 30D: 2W-1L (66.7%), no prior 30d data -> trends are strictly null
    const r30 = dashboard.ranges["30d"];
    expect(r30.gamesPlayed).toBe(3);
    expect(r30.winRate).toBe(66.7);
    expect(r30.winRateTrend).toBeNull();
    expect(r30.avgOpponentDuprTrend).toBeNull();
    expect(r30.avgMarginTrend).toBeNull();
    expect(r30.recentResults).toEqual(["L", "W", "W"]);
    expect(r30.partnerRecords.map((p) => p.username)).toEqual(["alex", "sam"]);

    // 90D: compares against m-old (170d ago, inside prior 90d window -> 100% win rate)
    const r90 = dashboard.ranges["90d"];
    expect(r90.winRateTrend).toBe(-33.3); // 66.7 - 100

    // All Time: 3W-1L (75%), includes 2025 match & partner
    const rAll = dashboard.ranges.all;
    expect(rAll.gamesPlayed).toBe(4);
    expect(rAll.winRate).toBe(75);
    expect(rAll.winRateTrend).toBeNull();
    expect(rAll.avgOpponentDuprTrend).toBeNull();
    expect(rAll.partnerRecords.map((p) => p.username)).toContain("oldpal");

    // Recent games are ordered newest -> oldest with scores, opponents, and partner
    expect(dashboard.recentGames).toHaveLength(4);
    expect(dashboard.recentGames[0]).toMatchObject({
      matchId: "m-7b",
      won: true,
      ownScore: 11,
      oppScore: 4,
      opponents: ["Opp 1", "Opp 2"],
      partner: "Alex",
    });
    expect(dashboard.recentGames[2]).toMatchObject({
      matchId: "m-prev7",
      won: false,
      ownScore: 9,
      oppScore: 11,
      opponents: ["Opp 1", "Opp 2"],
      partner: "Sam",
    });
  });

  it("excludes unrated matches from win rate and total game counts", () => {
    const unratedLoss: PlayerRecapMatch = {
      ...makeMatch("m-unrated", "2026-04-19T12:00:00Z", 5, 11),
      rated: false,
      ratingBefore: null,
      ratingAfter: null,
    };
    const ratedWin = makeMatch("m-rated", "2026-04-19T13:00:00Z", 11, 7);

    const dashboard = computePersonalStatsDashboard({
      accountId: "acc-self",
      history: [
        { sessionId: "s1", groupId: "g1", groupName: "Club", startedAt: new Date("2026-04-19T12:00:00Z"), wins: 1, losses: 0, rating: 1010 },
      ],
      matches: [unratedLoss, ratedWin],
      startingRating: 1000,
      now,
    });

    const r7 = dashboard.ranges["7d"];
    expect(r7.gamesPlayed).toBe(1);
    expect(r7.wins).toBe(1);
    expect(r7.losses).toBe(0);
    expect(r7.winRate).toBe(100);
    expect(r7.ratedWinRate).toBe(100);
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
