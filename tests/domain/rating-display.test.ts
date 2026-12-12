import { describe, expect, it } from "vitest";
import {
  DUPR_PRESETS,
  SKILL_TIERS,
  computeViewerRatingChange,
  duprToElo,
  eloToDupr,
  formatDupr,
  formatDuprDelta,
  formatDuprValue,
  formatSessionDuprDelta,
  getSkillTier,
  normalizeInitialRating,
} from "@/lib/domain/rating-display";
import type { StartedRoundRecord } from "@/lib/domain/types";

describe("rating-display", () => {
  describe("eloToDupr", () => {
    it("maps 1000 Elo to exactly 3.500 DUPR", () => {
      expect(eloToDupr(1000)).toBe(3.5);
    });

    it("maps anchor points correctly with 400 Elo = 1.0 DUPR", () => {
      expect(eloToDupr(400)).toBe(2.0);
      expect(eloToDupr(600)).toBe(2.5);
      expect(eloToDupr(800)).toBe(3.0);
      expect(eloToDupr(1200)).toBe(4.0);
      expect(eloToDupr(1400)).toBe(4.5);
      expect(eloToDupr(1600)).toBe(5.0);
      expect(eloToDupr(2000)).toBe(6.0);
      expect(eloToDupr(2800)).toBe(8.0);
    });

    it("clamps ratings between 2.000 and 8.000", () => {
      expect(eloToDupr(100)).toBe(2.0);
      expect(eloToDupr(3500)).toBe(8.0);
    });
  });

  describe("duprToElo", () => {
    it("maps 3.500 DUPR to 1000 Elo", () => {
      expect(duprToElo(3.5)).toBe(1000);
    });

    it("maps preset DUPR ratings to corresponding Elo integers", () => {
      expect(duprToElo(2.0)).toBe(400);
      expect(duprToElo(2.5)).toBe(600);
      expect(duprToElo(3.0)).toBe(800);
      expect(duprToElo(4.0)).toBe(1200);
      expect(duprToElo(4.5)).toBe(1400);
      expect(duprToElo(5.0)).toBe(1600);
      expect(duprToElo(6.0)).toBe(2000);
      expect(duprToElo(8.0)).toBe(2800);
    });

    it("rounds cleanly to integers", () => {
      // 3.525 -> 1000 + 0.025 * 400 = 1010
      expect(duprToElo(3.525)).toBe(1010);
    });

    it("clamps input between 2.0 and 8.0", () => {
      expect(duprToElo(1.5)).toBe(400);
      expect(duprToElo(9.0)).toBe(2800);
    });
  });

  describe("formatDuprValue", () => {
    it("cuts off at 3 decimals and removes unnecessary trailing zeros", () => {
      expect(formatDuprValue(3.5)).toBe("3.5");
      expect(formatDuprValue(3.52)).toBe("3.52");
      expect(formatDuprValue(3.525)).toBe("3.525");
      expect(formatDuprValue(3.5256)).toBe("3.526");
      expect(formatDuprValue(4.0)).toBe("4");
    });
  });

  describe("formatDupr", () => {
    it("formats Elo as a string with up to 3 decimals without trailing zeros", () => {
      expect(formatDupr(1000)).toBe("3.5");
      expect(formatDupr(900)).toBe("3.25");
      expect(formatDupr(1100)).toBe("3.75");
      expect(formatDupr(1010)).toBe("3.525");
      expect(formatDupr(1008)).toBe("3.52");
      expect(formatDupr(1200)).toBe("4");
    });
  });

  describe("formatDuprDelta", () => {
    it("formats positive deltas with a plus sign and up to 3 decimals without trailing zeros", () => {
      expect(formatDuprDelta(10)).toBe("+0.025");
      expect(formatDuprDelta(20)).toBe("+0.05");
    });

    it("formats negative deltas with a minus sign and up to 3 decimals without trailing zeros", () => {
      expect(formatDuprDelta(-10)).toBe("-0.025");
      expect(formatDuprDelta(-20)).toBe("-0.05");
    });

    it("formats zero delta with a sign", () => {
      expect(formatDuprDelta(0)).toBe("+0");
    });
  });

  describe("normalizeInitialRating", () => {
    it("converts DUPR float input (<= 8.0) into Elo integer", () => {
      expect(normalizeInitialRating(3.5)).toBe(1000);
      expect(normalizeInitialRating(4.0)).toBe(1200);
      expect(normalizeInitialRating(2.5)).toBe(600);
    });

    it("preserves raw Elo integer input (> 8.0)", () => {
      expect(normalizeInitialRating(1000)).toBe(1000);
      expect(normalizeInitialRating(1200)).toBe(1200);
    });
  });

  describe("getSkillTier", () => {
    it("classifies all 9 tiers accurately by DUPR value", () => {
      expect(getSkillTier(2.0).name).toBe("Beginner");
      expect(getSkillTier(2.499).name).toBe("Beginner");

      expect(getSkillTier(2.5).name).toBe("Advanced Beginner");
      expect(getSkillTier(2.999).name).toBe("Advanced Beginner");

      expect(getSkillTier(3.0).name).toBe("Intermediate");
      expect(getSkillTier(3.499).name).toBe("Intermediate");

      expect(getSkillTier(3.5).name).toBe("Advanced Intermediate");
      expect(getSkillTier(3.999).name).toBe("Advanced Intermediate");

      expect(getSkillTier(4.0).name).toBe("Competitive");
      expect(getSkillTier(4.499).name).toBe("Competitive");

      expect(getSkillTier(4.5).name).toBe("Advanced Competitive");
      expect(getSkillTier(4.999).name).toBe("Advanced Competitive");

      expect(getSkillTier(5.0).name).toBe("Expert");
      expect(getSkillTier(5.499).name).toBe("Expert");

      expect(getSkillTier(5.5).name).toBe("Professional");
      expect(getSkillTier(5.999).name).toBe("Professional");

      expect(getSkillTier(6.0).name).toBe("World-Class Professional");
      expect(getSkillTier(7.5).name).toBe("World-Class Professional");
    });

    it("includes description and range in the tier object", () => {
      const tier = getSkillTier(3.5);
      expect(tier.description).toContain("good basic skills and can think strategically");
      expect(tier.range).toBe("3.500 - 3.999");
    });
  });

  describe("DUPR_PRESETS and SKILL_TIERS", () => {
    it("exports exactly 6 standard presets", () => {
      expect(DUPR_PRESETS).toEqual([2.0, 2.5, 3.0, 3.5, 4.0, 4.5]);
    });

    it("exports 9 tiers in SKILL_TIERS catalog", () => {
      expect(SKILL_TIERS).toHaveLength(9);
    });
  });

  describe("formatSessionDuprDelta", () => {
    it("formats positive and negative deltas with 3 decimals", () => {
      expect(formatSessionDuprDelta(20)).toEqual({
        formatted: "+0.050",
        isPositive: true,
        isNegative: false,
      });
      expect(formatSessionDuprDelta(-10)).toEqual({
        formatted: "-0.025",
        isPositive: false,
        isNegative: true,
      });
    });

    it("normalizes tiny negative floating-point noise to +0.000", () => {
      expect(formatSessionDuprDelta(-0.04)).toEqual({
        formatted: "+0.000",
        isPositive: false,
        isNegative: false,
      });
    });
  });

  describe("computeViewerRatingChange", () => {
    const makeRound = (
      roundNumber: number,
      matches: StartedRoundRecord["matches"],
      matchPlayers: StartedRoundRecord["matchPlayers"],
    ): StartedRoundRecord => ({
      round: {
        id: `rnd_${roundNumber}`,
        sessionId: "ses_1",
        roundNumber,
        status: "completed",
        seed: 1,
        scoreBreakdown: {
          playingTime: 0,
          consecutiveSit: 0,
          partnerRepeat: 0,
          skillBalance: 0,
          opponentRepeat: 0,
          tieBreak: 0,
          total: 0,
        },
        createdAt: new Date("2026-10-10T12:00:00.000Z"),
        startedAt: new Date("2026-10-10T12:00:00.000Z"),
        completedAt: null,
        version: 1,
      },
      matches,
      matchPlayers,
      sits: [],
    });

    it("orders matches chronologically even when matchPlayers are sorted by random UUID matchId", () => {
      // Simulate 5 wins in an open-play round where match_id UUIDs sort out of chronological order
      const chronological = [
        { id: "m_z_game1", courtNumber: 1, completedAt: new Date("2026-10-10T12:10:00Z"), before: 1000, after: 1010 },
        { id: "m_c_game2", courtNumber: 2, completedAt: new Date("2026-10-10T12:20:00Z"), before: 1010, after: 1020 },
        { id: "m_m_game3", courtNumber: 3, completedAt: new Date("2026-10-10T12:30:00Z"), before: 1020, after: 1030 },
        { id: "m_b_game4", courtNumber: 4, completedAt: new Date("2026-10-10T12:40:00Z"), before: 1030, after: 1040 },
        { id: "m_a_game5", courtNumber: 5, completedAt: new Date("2026-10-10T12:50:00Z"), before: 1040, after: 1050 },
      ];

      const matches: StartedRoundRecord["matches"] = chronological.map((g) => ({
        id: g.id,
        roundId: "rnd_1",
        courtNumber: g.courtNumber,
        status: "completed",
        team1Score: 11,
        team2Score: 5,
        completedAt: g.completedAt,
        version: 1,
        rated: true,
      }));

      // Deliberately sort matchPlayers by matchId (putting game 5 first and game 1 last)
      const matchPlayers: StartedRoundRecord["matchPlayers"] = [...chronological]
        .sort((a, b) => a.id.localeCompare(b.id))
        .map((g) => ({
          matchId: g.id,
          playerId: "p1",
          team: 1,
          ratingBefore: g.before,
          ratingAfter: g.after,
        }));

      const change = computeViewerRatingChange([makeRound(1, matches, matchPlayers)], "p1");
      expect(change).toEqual({ before: 1000, after: 1050 });
    });

    it("excludes deleted or non-completed matches", () => {
      const matches: StartedRoundRecord["matches"] = [
        {
          id: "m1",
          roundId: "rnd_1",
          courtNumber: 1,
          status: "completed",
          team1Score: 11,
          team2Score: 5,
          completedAt: new Date("2026-10-10T12:10:00Z"),
          version: 1,
          rated: true,
        },
        {
          id: "m2",
          roundId: "rnd_1",
          courtNumber: 2,
          status: "completed",
          team1Score: 11,
          team2Score: 7,
          completedAt: new Date("2026-10-10T12:20:00Z"),
          version: 1,
          rated: true,
        },
      ];
      const matchPlayers: StartedRoundRecord["matchPlayers"] = [
        { matchId: "m1", playerId: "p1", team: 1, ratingBefore: 1000, ratingAfter: 1010 },
        { matchId: "m2", playerId: "p1", team: 1, ratingBefore: 1010, ratingAfter: 1020 },
      ];

      const change = computeViewerRatingChange(
        [makeRound(1, matches, matchPlayers)],
        "p1",
        new Set(["m2"]),
      );
      expect(change).toEqual({ before: 1000, after: 1010 });
    });
  });
});
