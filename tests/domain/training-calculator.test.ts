import { describe, expect, it } from "vitest";
import {
  calculateMetricValue,
  isBetterMetric,
  formatMetricDisplay,
  formatTargetDisplay,
  splitMetricParts,
  formatCompactAttemptValue,
  didHitTarget,
  getSafeYouTubeUrl,
  calculateAttemptPoints,
  calculateTotalPracticePoints,
  calculateWeeklyDrillXp,
  calculateWeeklyStreak,
  getSundayFromYearWeek,
  getWeekNumberFromDate,
  formatWeekOf,
  getWeekRange,
} from "@/lib/domain/training-calculator";

describe("Training Calculator", () => {
  describe("calculateMetricValue", () => {
    it("calculates accuracy percentage accurately", () => {
      expect(calculateMetricValue("accuracy", 15, 20)).toBe(75);
      expect(calculateMetricValue("accuracy", 1, 3)).toBe(33.3);
      expect(calculateMetricValue("accuracy", 20, 20)).toBe(100);
      expect(calculateMetricValue("accuracy", 0, 20)).toBe(0);
    });

    it("clamps accuracy to 0-100", () => {
      expect(calculateMetricValue("accuracy", 25, 20)).toBe(100);
      expect(calculateMetricValue("accuracy", -5, 20)).toBe(0);
    });

    it("handles non-accuracy formats by returning raw primary score", () => {
      expect(calculateMetricValue("highest_score", 42)).toBe(42);
      expect(calculateMetricValue("wins", 5)).toBe(5);
      expect(calculateMetricValue("completion", 100)).toBe(100);
      expect(calculateMetricValue("timed", 24.5)).toBe(24.5);
    });
  });

  describe("isBetterMetric", () => {
    it("handles higher-is-better metrics (streaks, accuracy, wins, reps)", () => {
      expect(isBetterMetric(80, 75, true)).toBe(true);
      expect(isBetterMetric(70, 75, true)).toBe(false);
      expect(isBetterMetric(75, 75, true)).toBe(false);
    });

    it("handles lower-is-better metrics (sprint times, agility courses)", () => {
      expect(isBetterMetric(28.4, 31.2, false)).toBe(true);
      expect(isBetterMetric(35.0, 31.2, false)).toBe(false);
      expect(isBetterMetric(31.2, 31.2, false)).toBe(false);
    });
  });

  describe("formatMetricDisplay", () => {
    it("formats accuracy with fraction and percentage", () => {
      expect(
        formatMetricDisplay({
          trackingFormat: "accuracy",
          metricValue: 75,
          scoreUnit: "drops",
          scorePrimary: 15,
          scoreSecondary: 20,
        }),
      ).toBe("15/20 (75%)");
    });

    it("formats timed duration in seconds", () => {
      expect(
        formatMetricDisplay({
          trackingFormat: "timed",
          metricValue: 28.5,
          scoreUnit: "seconds",
        }),
      ).toBe("28.5s");
    });

    it("formats wins with proper pluralization using scoreUnit", () => {
      expect(
        formatMetricDisplay({
          trackingFormat: "wins",
          metricValue: 1,
          scoreUnit: "games",
        }),
      ).toBe("1 game");
      expect(
        formatMetricDisplay({
          trackingFormat: "wins",
          metricValue: 4,
          scoreUnit: "games",
        }),
      ).toBe("4 games");
      expect(
        formatMetricDisplay({
          trackingFormat: "wins",
          metricValue: 7,
          scoreUnit: "points",
        }),
      ).toBe("7 points");
      expect(
        formatMetricDisplay({
          trackingFormat: "wins",
          metricValue: 1,
          scoreUnit: "wins",
        }),
      ).toBe("1 win");
    });

    it("formats highest score with custom score unit", () => {
      expect(
        formatMetricDisplay({
          trackingFormat: "highest_score",
          metricValue: 84,
          scoreUnit: "dinks",
        }),
      ).toBe("84 dinks");
    });
  });

  describe("formatTargetDisplay", () => {
    it("formats targets congruently with how results are recorded", () => {
      expect(formatTargetDisplay({ trackingFormat: "accuracy", target: 75, scoreUnit: "drops" })).toBe("75%");
      expect(formatTargetDisplay({ trackingFormat: "timed", target: 30, scoreUnit: "seconds" })).toBe("30s");
      expect(formatTargetDisplay({ trackingFormat: "wins", target: 7, scoreUnit: "points" })).toBe("7 points");
      expect(formatTargetDisplay({ trackingFormat: "wins", target: 1, scoreUnit: "games" })).toBe("1 game");
      expect(formatTargetDisplay({ trackingFormat: "highest_score", target: 40, scoreUnit: "dinks" })).toBe("40 dinks");
    });
  });

  describe("splitMetricParts, formatCompactAttemptValue, and didHitTarget", () => {
    it("splits metrics into display value and unit parts", () => {
      expect(splitMetricParts({ trackingFormat: "highest_score", metricValue: 20, scoreUnit: "rallies" })).toEqual({
        value: "20",
        unit: "rallies",
      });
      expect(splitMetricParts({ trackingFormat: "highest_score", metricValue: 1, scoreUnit: "returns" })).toEqual({
        value: "1",
        unit: "return",
      });
      expect(splitMetricParts({ trackingFormat: "accuracy", metricValue: 80, scoreUnit: "drops" })).toEqual({
        value: "80%",
        unit: "",
      });
      expect(splitMetricParts({ trackingFormat: "timed", metricValue: 27.5, scoreUnit: "seconds" })).toEqual({
        value: "27.5s",
        unit: "",
      });
    });

    it("formats compact attempt values without trailing units", () => {
      expect(formatCompactAttemptValue({ trackingFormat: "highest_score", metricValue: 24, scorePrimary: 24 })).toBe("24");
      expect(formatCompactAttemptValue({ trackingFormat: "accuracy", metricValue: 80, scorePrimary: 16 })).toBe("80%");
      expect(formatCompactAttemptValue({ trackingFormat: "timed", metricValue: 27.8, scorePrimary: 27.8 })).toBe("27.8s");
    });

    it("checks target completion for both higher-is-better and lower-is-better drills", () => {
      expect(didHitTarget(24, 20, true)).toBe(true);
      expect(didHitTarget(20, 20, true)).toBe(true);
      expect(didHitTarget(18, 20, true)).toBe(false);
      expect(didHitTarget(27.8, 30, false)).toBe(true);
      expect(didHitTarget(32, 30, false)).toBe(false);
      expect(didHitTarget(24, null, true)).toBe(false);
    });

    it("accepts only https YouTube URLs for watch links", () => {
      expect(getSafeYouTubeUrl("https://www.youtube.com/watch?v=dQw4w9WgXcQ")).toBe(
        "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
      );
      expect(getSafeYouTubeUrl("https://www.youtube.com/watch?v=gbaeXdXUqXc&t=0")).toBe(
        "https://www.youtube.com/watch?v=gbaeXdXUqXc&t=0",
      );
      expect(getSafeYouTubeUrl("https://youtu.be/dQw4w9WgXcQ")).toBe("https://youtu.be/dQw4w9WgXcQ");
      expect(getSafeYouTubeUrl("https://youtu.be/ZpESv_bhoyE?t=70")).toBe(
        "https://youtu.be/ZpESv_bhoyE?t=70",
      );
      expect(getSafeYouTubeUrl("https://m.youtube.com/watch?v=abc123")).toBe(
        "https://m.youtube.com/watch?v=abc123",
      );
      expect(getSafeYouTubeUrl("http://youtube.com/watch?v=abc123")).toBeNull();
      expect(getSafeYouTubeUrl("https://vimeo.com/123456")).toBeNull();
      expect(getSafeYouTubeUrl("javascript:alert(1)")).toBeNull();
      expect(getSafeYouTubeUrl(null)).toBeNull();
    });
  });

  describe("calculateAttemptPoints", () => {
    it("awards base participation points", () => {
      expect(
        calculateAttemptPoints({
          isPersonalBest: false,
          metTargetBenchmark: false,
          isFirstAttemptToday: false,
        }),
      ).toBe(10);
    });

    it("adds daily consistency bonus for first attempt today", () => {
      expect(
        calculateAttemptPoints({
          isPersonalBest: false,
          metTargetBenchmark: false,
          isFirstAttemptToday: true,
        }),
      ).toBe(15);
    });

    it("adds benchmark and personal best bonuses", () => {
      expect(
        calculateAttemptPoints({
          isPersonalBest: true,
          metTargetBenchmark: true,
          isFirstAttemptToday: true,
        }),
      ).toBe(55); // 10 base + 5 consistency + 15 benchmark + 25 PB
    });
  });

  describe("calculateTotalPracticePoints", () => {
    it("combines attempts, unique practice days, and personal bests", () => {
      expect(
        calculateTotalPracticePoints({
          totalCompleted: 4,
          totalDaysPracticed: 2,
          personalBestsCount: 1,
        }),
      ).toBe(75); // 4*10 + 2*5 + 1*25
    });
  });

  describe("calculateWeeklyDrillXp", () => {
    it("computes per-drill XP and tracks Target and PB bonuses hit", () => {
      const result = calculateWeeklyDrillXp({
        planResults: [
          { challengeId: "c1", metricValue: 40, recordedAt: new Date("2026-11-22T10:00:00Z") },
          { challengeId: "c1", metricValue: 20, recordedAt: new Date("2026-11-22T11:00:00Z") },
          { challengeId: "c2", metricValue: 5, recordedAt: new Date("2026-11-23T10:00:00Z") },
        ],
        targetsByChallenge: new Map([
          ["c1", 40],
          ["c2", 10],
        ]),
        higherIsBetterByChallenge: new Map([
          ["c1", true],
          ["c2", true],
        ]),
        personalBests: new Map([["c1", 40]]),
      });

      // c1 attempt 1: 10 base + 5 first of day + 15 target + 25 PB = 55; attempt 2: 10 base => 65
      expect(result.byChallenge).toEqual({ c1: 65, c2: 15 });
      expect(result.bonusesByChallenge).toEqual({
        c1: { hitTarget: true, hitPb: true },
        c2: { hitTarget: false, hitPb: false },
      });
      expect(result.totalXp).toBe(80);
    });
  });

  describe("Sunday Week Calculations", () => {
    it("calculates the Sunday date of a given week correctly", () => {
      // 2026 week 48 corresponds to week of Sunday Nov 22, 2026
      const sunday = getSundayFromYearWeek(2026, 48);
      expect(sunday.getDay()).toBe(0); // Sunday
      expect(sunday.getFullYear()).toBe(2026);
      expect(sunday.getMonth()).toBe(10); // Nov (0-indexed)
      expect(sunday.getDate()).toBe(22);
    });

    it("calculates week number from date consistently", () => {
      const date = new Date(2026, 10, 22); // Nov 22, 2026 (Sunday)
      const { year, weekNumber } = getWeekNumberFromDate(date);
      expect(year).toBe(2026);
      expect(weekNumber).toBe(48);
    });

    it("returns a Sunday-to-Sunday range that contains every day of the week", () => {
      const { start, end } = getWeekRange(2026, 48);
      expect(start).toEqual(new Date(2026, 10, 22));
      expect(end).toEqual(new Date(2026, 10, 29));

      // Sunday (start of the app's week) and Saturday night both fall in week 48,
      // matching getWeekNumberFromDate.
      for (const day of [new Date(2026, 10, 22, 9), new Date(2026, 10, 28, 23, 30)]) {
        expect(getWeekNumberFromDate(day)).toEqual({ year: 2026, weekNumber: 48 });
        expect(day >= start && day < end).toBe(true);
      }
      expect(new Date(2026, 10, 29, 0, 0) < end).toBe(false);
    });

    it("formats week for display as Nov 22, 2026", () => {
      const formatted = formatWeekOf(2026, 48);
      expect(formatted).toBe("Nov 22, 2026");
    });

    it("keeps all days in a year-boundary Sunday–Saturday week under one (year, weekNumber)", () => {
      const dec27 = new Date(2026, 11, 27, 12); // Sun Dec 27, 2026
      const dec31 = new Date(2026, 11, 31, 23); // Thu Dec 31, 2026
      const jan1 = new Date(2027, 0, 1, 0, 5); // Fri Jan 1, 2027
      const jan2 = new Date(2027, 0, 2, 23); // Sat Jan 2, 2027
      const jan3 = new Date(2027, 0, 3, 9); // Sun Jan 3, 2027

      expect(getWeekNumberFromDate(dec27)).toEqual({ year: 2026, weekNumber: 53 });
      expect(getWeekNumberFromDate(dec31)).toEqual({ year: 2026, weekNumber: 53 });
      expect(getWeekNumberFromDate(jan1)).toEqual({ year: 2026, weekNumber: 53 });
      expect(getWeekNumberFromDate(jan2)).toEqual({ year: 2026, weekNumber: 53 });
      expect(getWeekNumberFromDate(jan3)).toEqual({ year: 2027, weekNumber: 2 });
    });
  });

  describe("calculateWeeklyStreak", () => {
    it("counts consecutive Sunday-Saturday weeks including current week", () => {
      const now = new Date(2026, 11, 1, 12); // Tue Dec 1, 2026 (week of Nov 29)
      const dates = [
        new Date(2026, 11, 1), // week of Nov 29
        new Date(2026, 10, 25), // week of Nov 22
        new Date(2026, 10, 17), // week of Nov 15
        new Date(2026, 10, 1), // gap before Nov 15
      ];
      expect(calculateWeeklyStreak(dates, now)).toBe(3);
    });

    it("keeps streak alive if last week had activity and current week has none yet", () => {
      const now = new Date(2026, 11, 1, 12); // Tue Dec 1, 2026
      const dates = [
        new Date(2026, 10, 25), // week of Nov 22
        new Date(2026, 10, 18), // week of Nov 15
      ];
      expect(calculateWeeklyStreak(dates, now)).toBe(2);
    });

    it("returns 0 when neither this week nor last week has activity", () => {
      const now = new Date(2026, 11, 1, 12);
      const dates = [new Date(2026, 10, 10)];
      expect(calculateWeeklyStreak(dates, now)).toBe(0);
    });
  });
});

