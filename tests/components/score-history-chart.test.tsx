import React from "react";
import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import {
  ScoreHistoryChart,
  filterHistoryByTimeRange,
  computeYAxisTicks,
  computePointHitRadius,
  hasExceededMouseDragThreshold,
  findClosestSessionIndex,
  calculateSvgXFromClientX,
  RATING_TIME_RANGES,
} from "@/components/players/score-history-chart";
import type { PlayerSessionHistoryRecord } from "@/lib/domain/types";

describe("ScoreHistoryChart", () => {
  it("renders empty state message without time-range filter tabs when history is empty", () => {
    const html = renderToStaticMarkup(<ScoreHistoryChart history={[]} />);
    expect(html).toContain("Your rating history will appear after your first session.");
    expect(html).toContain("Rating over time");
    expect(html).not.toContain('data-testid="rating-timeline-filter"');
    expect(html).not.toContain('data-testid="rating-range-week"');
    expect(html).not.toContain('data-testid="rating-range-month"');
    expect(html).not.toContain('data-testid="rating-range-quarter"');
    expect(html).not.toContain('data-testid="rating-range-all"');
  });

  it("measures 'All time' from the starting rating, so a first session shows its change", () => {
    const history: PlayerSessionHistoryRecord[] = [
      { sessionId: "s1", groupId: "g1", groupName: "Club A", rating: 1050, wins: 2, losses: 0, startedAt: new Date("2026-09-01T10:00:00Z") },
    ];
    const html = renderToStaticMarkup(<ScoreHistoryChart history={history} startingRating={1000} />);
    expect(html).toContain("3.5 → 3.625 rating");
    expect(renderToStaticMarkup(<ScoreHistoryChart history={history} />)).toContain("3.625 → 3.625 rating");
  });

  it("renders SVG chart with points, line, date labels, and active 'All time' filter for session records", () => {
    const history: PlayerSessionHistoryRecord[] = [
      {
        sessionId: "s1",
        groupId: "g1",
        groupName: "Club A",
        rating: 1000,
        wins: 3,
        losses: 1,
        startedAt: new Date("2026-09-01T10:00:00Z"),
      },
      {
        sessionId: "s2",
        groupId: "g1",
        groupName: "Club A",
        rating: 1050,
        wins: 4,
        losses: 0,
        startedAt: new Date("2026-09-15T10:00:00Z"),
      },
    ];

    const html = renderToStaticMarkup(<ScoreHistoryChart history={history} />);
    expect(html).toContain('role="img"');
    expect(html).toContain('data-testid="rating-point-0"');
    expect(html).toContain('data-testid="rating-point-1"');
    expect(html).toContain("3.5 → 3.625 rating");
    expect(html).toContain('aria-label="Rating 3.5 on');
    expect(html).toContain('aria-label="Rating 3.625 on');

    // Filter controls in the top right using shared SegmentedTabs (W, M, 3M, All)
    expect(html).toContain('data-testid="rating-timeline-filter"');
    expect(html).toContain('aria-label="Filter rating timeline"');
    for (const range of RATING_TIME_RANGES) {
      expect(html).toContain(`aria-label="${range.label}"`);
      expect(html).toContain(`>${range.shortLabel}<`);
      expect(html).toContain(`data-testid="rating-range-${range.id}"`);
    }
    // "All time" is active by default
    expect(html).toContain('aria-selected="true"');
    expect(html).toMatch(/aria-selected="true"[^>]*data-testid="rating-range-all"/);
    expect(html).not.toContain('top-12 sm:top-0');

    // Clearer line, green dots, and clean chart dimensions
    expect(html).toContain('viewBox="0 0 400 214"');
    expect(html).toContain('stroke-width="2.25"');
    expect(html).toContain('r="3.5"');
    expect(html).toContain('fill="var(--color-accent)"');
    expect(html).not.toContain('fill="white"');
  });

  it("describes a single session as a starting point instead of a one-dot chart", () => {
    const history: PlayerSessionHistoryRecord[] = [
      {
        sessionId: "s1",
        groupId: "g1",
        groupName: "Club A",
        rating: 1000,
        wins: 2,
        losses: 2,
        startedAt: new Date("2026-09-01T10:00:00Z"),
      },
    ];

    const html = renderToStaticMarkup(<ScoreHistoryChart history={history} startingRating={950} />);
    expect(html).toContain('data-testid="rating-chart-first-session"');
    expect(html).toContain("rating after your first session.");
    expect(html).toContain("Play another session to see your rating trend over time.");
    expect(html).not.toContain('data-testid="rating-point-0"');
    expect(html).not.toContain('data-testid="rating-timeline-filter"');
  });

  it("renders empty state when no sessions fall within truncated time range", () => {
    const referenceDate = new Date("2026-11-09T12:00:00Z");
    const history: PlayerSessionHistoryRecord[] = [
      {
        sessionId: "s1",
        groupId: "g1",
        groupName: "Club A",
        rating: 1000,
        wins: 2,
        losses: 2,
        startedAt: new Date("2026-08-01T10:00:00Z"), // > 3 months ago
      },
    ];

    const html = renderToStaticMarkup(
      <ScoreHistoryChart
        history={history}
        initialTimeRange="week"
        referenceDate={referenceDate}
      />
    );
    expect(html).toContain('data-testid="rating-chart-empty-range"');
    expect(html).toContain("No rating history in the selected time period.");
    expect(html).not.toContain('data-testid="rating-point-0"');
  });

  it("truncates timeline to only include sessions in the chosen period", () => {
    const referenceDate = new Date("2026-11-09T12:00:00Z");
    const history: PlayerSessionHistoryRecord[] = [
      {
        sessionId: "s_old",
        groupId: "g1",
        groupName: "Club A",
        rating: 1000,
        wins: 1,
        losses: 1,
        startedAt: new Date("2026-01-01T10:00:00Z"), // ~10 months ago
      },
      {
        sessionId: "s_month",
        groupId: "g1",
        groupName: "Club A",
        rating: 1050,
        wins: 2,
        losses: 0,
        startedAt: new Date("2026-10-25T10:00:00Z"), // 15 days ago
      },
      {
        sessionId: "s_week",
        groupId: "g1",
        groupName: "Club A",
        rating: 1100,
        wins: 3,
        losses: 0,
        startedAt: new Date("2026-11-06T10:00:00Z"), // 3 days ago
      },
    ];

    // Week: only s_week
    const weekHtml = renderToStaticMarkup(
      <ScoreHistoryChart
        history={history}
        initialTimeRange="week"
        referenceDate={referenceDate}
      />
    );
    expect(weekHtml).toContain('data-testid="rating-point-0"');
    expect(weekHtml).not.toContain('data-testid="rating-point-1"');
    expect(weekHtml).toContain("3.75 → 3.75 rating");

    // Month: s_month and s_week
    const monthHtml = renderToStaticMarkup(
      <ScoreHistoryChart
        history={history}
        initialTimeRange="month"
        referenceDate={referenceDate}
      />
    );
    expect(monthHtml).toContain('data-testid="rating-point-0"');
    expect(monthHtml).toContain('data-testid="rating-point-1"');
    expect(monthHtml).not.toContain('data-testid="rating-point-2"');
    expect(monthHtml).toContain("3.625 → 3.75 rating");

    // 3 Months (quarter): s_month and s_week (s_old is > 90 days ago)
    const quarterHtml = renderToStaticMarkup(
      <ScoreHistoryChart
        history={history}
        initialTimeRange="quarter"
        referenceDate={referenceDate}
      />
    );
    expect(quarterHtml).toContain('data-testid="rating-point-0"');
    expect(quarterHtml).toContain('data-testid="rating-point-1"');
    expect(quarterHtml).not.toContain('data-testid="rating-point-2"');
    expect(quarterHtml).toContain("3.625 → 3.75 rating");
  });

  it("renders y-axis markings with tick marks, labels, and horizontal gridlines", () => {
    const history: PlayerSessionHistoryRecord[] = [
      {
        sessionId: "s1",
        groupId: "g1",
        groupName: "Club A",
        rating: 1000,
        wins: 3,
        losses: 1,
        startedAt: new Date("2026-09-01T10:00:00Z"),
      },
      {
        sessionId: "s2",
        groupId: "g1",
        groupName: "Club A",
        rating: 1050,
        wins: 4,
        losses: 0,
        startedAt: new Date("2026-09-15T10:00:00Z"),
      },
    ];

    const html = renderToStaticMarkup(<ScoreHistoryChart history={history} />);
    expect(html).toContain('data-testid="rating-y-tick-0"');
    expect(html).toContain('data-testid="rating-y-tick-1"');
    expect(html).toContain('stroke-dasharray="3 3"');
    // At least one y-axis rating label like 3.5 or 3.50 is rendered
    expect(html).toMatch(/>3\.[0-9]+/);
  });

  it("computeYAxisTicks computes clean DUPR steps within rating range", () => {
    const ticks = computeYAxisTicks(975, 1075, 100);
    expect(ticks.length).toBeGreaterThanOrEqual(2);
    expect(ticks.some((t) => t.label === "3.5")).toBe(true);
    for (const tick of ticks) {
      expect(tick.y).toBeGreaterThanOrEqual(25);
      expect(tick.y).toBeLessThanOrEqual(180);
    }
  });

  it("omits visible dots on sessions where rating did not change and renders green dots when it did", () => {
    const history: PlayerSessionHistoryRecord[] = [
      { sessionId: "s1", groupId: "g1", groupName: "Club A", rating: 1000, wins: 0, losses: 0, startedAt: new Date("2026-09-01T10:00:00Z") },
      { sessionId: "s2", groupId: "g1", groupName: "Club A", rating: 1040, wins: 3, losses: 0, startedAt: new Date("2026-09-08T10:00:00Z") },
      { sessionId: "s3", groupId: "g1", groupName: "Club A", rating: 1040, wins: 0, losses: 0, startedAt: new Date("2026-09-15T10:00:00Z") },
      { sessionId: "s4", groupId: "g1", groupName: "Club A", rating: 1070, wins: 2, losses: 1, startedAt: new Date("2026-09-22T10:00:00Z") },
    ];

    const html = renderToStaticMarkup(<ScoreHistoryChart history={history} startingRating={1000} />);
    expect(html).not.toContain('data-testid="rating-dot-0"');
    expect(html).toContain('data-testid="rating-dot-1"');
    expect(html).not.toContain('data-testid="rating-dot-2"');
    expect(html).toContain('data-testid="rating-dot-3"');
    // Interactive scrubber points remain available for all sessions
    expect(html).toContain('data-testid="rating-point-2"');
  });

  it("renders scrubber container with touch-pan-y and swipe hint for interactive timeline exploration", () => {
    const history: PlayerSessionHistoryRecord[] = [
      {
        sessionId: "s1",
        groupId: "g1",
        groupName: "Club A",
        rating: 1000,
        wins: 2,
        losses: 0,
        startedAt: new Date("2026-09-01T10:00:00Z"),
      },
      {
        sessionId: "s2",
        groupId: "g1",
        groupName: "Club A",
        rating: 1050,
        wins: 2,
        losses: 0,
        startedAt: new Date("2026-09-15T10:00:00Z"),
      },
    ];

    const html = renderToStaticMarkup(<ScoreHistoryChart history={history} />);
    expect(html).toContain('data-testid="rating-chart-scrubber"');
    expect(html).toContain("touch-pan-y");
    expect(html).toContain("select-none");
    expect(html).toContain("Swipe or hover to explore");
  });
});

describe("findClosestSessionIndex", () => {
  it("returns 0 for empty or single-point arrays", () => {
    expect(findClosestSessionIndex([], 100)).toBe(0);
    expect(findClosestSessionIndex([{ x: 200 }], 50)).toBe(0);
    expect(findClosestSessionIndex([{ x: 200 }], 350)).toBe(0);
  });

  it("finds closest session point across multiple coordinates", () => {
    const points = [{ x: 36 }, { x: 209 }, { x: 382 }];

    // Left of or near first point
    expect(findClosestSessionIndex(points, 0)).toBe(0);
    expect(findClosestSessionIndex(points, 36)).toBe(0);
    expect(findClosestSessionIndex(points, 100)).toBe(0);

    // Near middle point
    expect(findClosestSessionIndex(points, 150)).toBe(1);
    expect(findClosestSessionIndex(points, 209)).toBe(1);
    expect(findClosestSessionIndex(points, 250)).toBe(1);

    // Near or right of last point
    expect(findClosestSessionIndex(points, 350)).toBe(2);
    expect(findClosestSessionIndex(points, 382)).toBe(2);
    expect(findClosestSessionIndex(points, 450)).toBe(2);
  });
});

describe("calculateSvgXFromClientX", () => {
  it("calculates proportional svgX based on client bounding rect", () => {
    const rect = { left: 100, width: 800 };

    // At left edge
    expect(calculateSvgXFromClientX(100, rect)).toBe(0);
    // In middle
    expect(calculateSvgXFromClientX(500, rect)).toBe(200);
    // At right edge
    expect(calculateSvgXFromClientX(900, rect)).toBe(400);
  });

  it("handles zero or negative width gracefully", () => {
    expect(calculateSvgXFromClientX(100, { left: 100, width: 0 })).toBe(200);
    expect(calculateSvgXFromClientX(100, { left: 100, width: -50 })).toBe(200);
  });
});

describe("computePointHitRadius", () => {
  it("uses full 16px hit radius for sparse charts and shrinks to avoid overlapping neighbors in dense charts", () => {
    expect(computePointHitRadius(1)).toBe(16);
    expect(computePointHitRadius(2)).toBe(16);
    expect(computePointHitRadius(10)).toBe(16);
    // 25 points => stepX = 336 / 24 = 14 => radius = 7 so adjacent hit circles never overlap
    expect(computePointHitRadius(25)).toBe(7);
    // Very dense charts clamp to a 4px minimum
    expect(computePointHitRadius(100)).toBe(4);
  });
});

describe("hasExceededMouseDragThreshold", () => {
  it("ignores tiny click jitter within 4px and activates drag beyond 4px", () => {
    expect(hasExceededMouseDragThreshold(100, 100, 100, 100)).toBe(false);
    expect(hasExceededMouseDragThreshold(100, 100, 103, 102)).toBe(false);
    expect(hasExceededMouseDragThreshold(100, 100, 104, 100)).toBe(false);
    expect(hasExceededMouseDragThreshold(100, 100, 105, 100)).toBe(true);
    expect(hasExceededMouseDragThreshold(100, 100, 100, 105)).toBe(true);
  });
});

describe("filterHistoryByTimeRange", () => {
  const referenceDate = new Date("2026-11-09T12:00:00Z");
  const records: PlayerSessionHistoryRecord[] = [
    {
      sessionId: "s_old",
      groupId: "g1",
      groupName: "Club A",
      rating: 1000,
      wins: 1,
      losses: 1,
      startedAt: new Date("2025-01-01T10:00:00Z"), // > 1 year ago
    },
    {
      sessionId: "s_quarter",
      groupId: "g1",
      groupName: "Club A",
      rating: 1020,
      wins: 1,
      losses: 1,
      startedAt: new Date("2026-09-01T10:00:00Z"), // ~70 days ago
    },
    {
      sessionId: "s_month",
      groupId: "g1",
      groupName: "Club A",
      rating: 1040,
      wins: 2,
      losses: 0,
      startedAt: new Date("2026-10-25T10:00:00Z"), // 15 days ago
    },
    {
      sessionId: "s_week",
      groupId: "g1",
      groupName: "Club A",
      rating: 1080,
      wins: 3,
      losses: 0,
      startedAt: new Date("2026-11-06T10:00:00Z"), // 3 days ago
    },
  ];

  it("returns all records when range is 'all'", () => {
    const result = filterHistoryByTimeRange(records, "all", referenceDate);
    expect(result).toHaveLength(4);
  });

  it("filters to records within 7 days for 'week'", () => {
    const result = filterHistoryByTimeRange(records, "week", referenceDate);
    expect(result.map((r) => r.sessionId)).toEqual(["s_week"]);
  });

  it("filters to records within 30 days for 'month'", () => {
    const result = filterHistoryByTimeRange(records, "month", referenceDate);
    expect(result.map((r) => r.sessionId)).toEqual(["s_month", "s_week"]);
  });

  it("filters to records within 90 days for 'quarter'", () => {
    const result = filterHistoryByTimeRange(records, "quarter", referenceDate);
    expect(result.map((r) => r.sessionId)).toEqual(["s_quarter", "s_month", "s_week"]);
  });
});
