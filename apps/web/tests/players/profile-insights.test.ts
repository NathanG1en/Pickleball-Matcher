import { describe, expect, it } from "vitest";
import { computeProfileInsights } from "@/lib/players/profile-insights";
import type {
  PlayerRecapMatch,
  PlayerSessionHistoryRecord,
  PlayerSynergyRecord,
} from "@/lib/domain/types";

function makeMatch(overrides: Partial<PlayerRecapMatch> & { matchId: string }): PlayerRecapMatch {
  return {
    sessionId: "ses-1",
    groupId: "grp-1",
    groupName: "Sunday Club",
    completedAt: new Date("2026-04-10T15:00:00Z"),
    rated: true,
    playerTeam: 1,
    team1Score: 11,
    team2Score: 7,
    ratingBefore: 1000,
    ratingAfter: 1012,
    participants: [
      { playerId: "p-self", accountId: "acc-self", name: "Self", username: "self", avatarColor: null, avatarIcon: null, team: 1, ratingBefore: 1000, ratingAfter: 1012 },
      { playerId: "p-ally", accountId: "acc-ally", name: "Alex", username: "alex", avatarColor: null, avatarIcon: null, team: 1, ratingBefore: 1000, ratingAfter: 1012 },
      { playerId: "p-opp1", accountId: "acc-opp1", name: "Sam", username: "sam", avatarColor: null, avatarIcon: null, team: 2, ratingBefore: 1000, ratingAfter: 988 },
      { playerId: "p-opp2", accountId: "acc-opp2", name: "Jordan", username: "jordan", avatarColor: null, avatarIcon: null, team: 2, ratingBefore: 1000, ratingAfter: 988 },
    ],
    ...overrides,
  };
}

describe("computeProfileInsights", () => {
  it("handles empty history and matches gracefully", () => {
    const insights = computeProfileInsights({
      accountId: "acc-self",
      history: [],
      matches: [],
      synergies: [],
      startingRating: 1000,
      now: new Date("2026-04-15T12:00:00Z"),
    });

    expect(insights.recentForm.results).toEqual([]);
    expect(insights.recentForm.currentStreak).toBeNull();
    expect(insights.recentForm.longestWinStreak).toBe(0);
    expect(insights.recentForm.ratingDelta30dDupr).toBeNull();
    expect(insights.ratingMilestones.peakDupr).toBeNull();
    expect(insights.gameBreakdown.totalMatches).toBe(0);
    expect(insights.gameBreakdown.avgPointDiff).toBeNull();
    expect(insights.topChemistryPartners).toEqual([]);
    expect(insights.rivals.toughest).toBeNull();
    expect(insights.rivals.favorite).toBeNull();
    expect(insights.cadence.sessionsThisMonth).toBe(0);
    expect(insights.cadence.activeWeekStreak).toBe(0);
  });

  it("computes recent form, streaks, clutch games, pickles, partners, rivals, and cadence", () => {
    const now = new Date("2026-04-15T12:00:00Z");
    const history: PlayerSessionHistoryRecord[] = [
      { sessionId: "s1", groupId: "g1", groupName: "Club", startedAt: new Date("2026-03-01T10:00:00Z"), wins: 2, losses: 1, rating: 1020, type: "regular" },
      { sessionId: "s2", groupId: "g1", groupName: "Club", startedAt: new Date("2026-04-06T10:00:00Z"), wins: 3, losses: 0, rating: 1080, type: "open_play" },
      { sessionId: "s3", groupId: "g1", groupName: "Club", startedAt: new Date("2026-04-14T10:00:00Z"), wins: 2, losses: 1, rating: 1060, type: "regular" },
    ];

    const matches: PlayerRecapMatch[] = [
      // Win 11-9 (clutch win) vs Sam & Jordan, with Alex
      makeMatch({ matchId: "m1", completedAt: new Date("2026-04-06T10:10:00Z"), team1Score: 11, team2Score: 9 }),
      // Win 11-0 (pickle dealt!) vs Sam & Jordan, with Alex
      makeMatch({ matchId: "m2", completedAt: new Date("2026-04-06T10:30:00Z"), team1Score: 11, team2Score: 0 }),
      // Loss 9-11 (clutch loss) vs Taylor & Jordan, with Alex
      makeMatch({
        matchId: "m3",
        completedAt: new Date("2026-04-14T10:10:00Z"),
        team1Score: 9,
        team2Score: 11,
        participants: [
          { playerId: "p-self", accountId: "acc-self", name: "Self", username: "self", avatarColor: null, avatarIcon: null, team: 1, ratingBefore: 1000, ratingAfter: 990 },
          { playerId: "p-ally", accountId: "acc-ally", name: "Alex", username: "alex", avatarColor: null, avatarIcon: null, team: 1, ratingBefore: 1000, ratingAfter: 990 },
          { playerId: "p-opp3", accountId: "acc-taylor", name: "Taylor", username: "taylor", avatarColor: null, avatarIcon: null, team: 2, ratingBefore: 1000, ratingAfter: 1010 },
          { playerId: "p-opp2", accountId: "acc-opp2", name: "Jordan", username: "jordan", avatarColor: null, avatarIcon: null, team: 2, ratingBefore: 1000, ratingAfter: 1010 },
        ],
      }),
      // Loss 0-11 (pickle received) vs Taylor & Jordan, with Alex
      makeMatch({
        matchId: "m4",
        completedAt: new Date("2026-04-14T10:30:00Z"),
        team1Score: 0,
        team2Score: 11,
        participants: [
          { playerId: "p-self", accountId: "acc-self", name: "Self", username: "self", avatarColor: null, avatarIcon: null, team: 1, ratingBefore: 990, ratingAfter: 970 },
          { playerId: "p-ally", accountId: "acc-ally", name: "Alex", username: "alex", avatarColor: null, avatarIcon: null, team: 1, ratingBefore: 990, ratingAfter: 970 },
          { playerId: "p-opp3", accountId: "acc-taylor", name: "Taylor", username: "taylor", avatarColor: null, avatarIcon: null, team: 2, ratingBefore: 1010, ratingAfter: 1030 },
          { playerId: "p-opp2", accountId: "acc-opp2", name: "Jordan", username: "jordan", avatarColor: null, avatarIcon: null, team: 2, ratingBefore: 1010, ratingAfter: 1030 },
        ],
      }),
    ];

    const synergies: PlayerSynergyRecord[] = [
      { accountId1: "acc-ally", accountId2: "acc-self", matchesPlayed: 4, wins: 2, synergyScore: 0.12, updatedAt: now },
    ];

    const insights = computeProfileInsights({
      accountId: "acc-self",
      history,
      matches,
      synergies,
      startingRating: 1000,
      now,
    });

    expect(insights.recentForm.results).toEqual(["W", "W", "L", "L"]);
    expect(insights.recentForm.currentStreak).toEqual({ type: "L", count: 2 });
    expect(insights.recentForm.longestWinStreak).toBe(2);
    expect(insights.recentForm.ratingDelta30dDupr).toBeGreaterThan(0);

    expect(insights.ratingMilestones.peakDupr).toBe(3.7);
    expect(insights.ratingMilestones.bestSessionGainDupr).toBe(0.15);

    expect(insights.gameBreakdown.clutchWins).toBe(1);
    expect(insights.gameBreakdown.clutchLosses).toBe(1);
    expect(insights.gameBreakdown.clutchWinRate).toBe(50);
    expect(insights.gameBreakdown.picklesDealt).toBe(1);
    expect(insights.gameBreakdown.picklesReceived).toBe(1);
    expect(insights.gameBreakdown.mostGamesInDay).toBe(2);
    expect(insights.gameBreakdown.avgPointDiff).toBe(0);

    expect(insights.topChemistryPartners).toHaveLength(1);
    expect(insights.topChemistryPartners[0]?.username).toBe("alex");
    expect(insights.topChemistryPartners[0]?.synergyScore).toBe(0.12);

    // Taylor: 0W-2L (0% -> toughest), Sam: 2W-0L (100% -> favorite)
    expect(insights.rivals.toughest?.username).toBe("taylor");
    expect(insights.rivals.favorite?.username).toBe("sam");

    expect(insights.cadence.sessionsThisMonth).toBe(2);
    expect(insights.cadence.activeWeekStreak).toBe(2);
    expect(insights.cadence.avgGamesPerSession).toBe(3);
    expect(insights.cadence.regular.sessions).toBe(2);
    expect(insights.cadence.openPlay.sessions).toBe(1);
  });
});
