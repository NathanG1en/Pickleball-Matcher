import { useMemo, useRef, useState } from "react";
import {
  type GestureResponderEvent,
  type LayoutChangeEvent,
  Pressable,
  StyleSheet,
  View,
} from "react-native";
import Svg, { Circle, G, Line, Polyline, Text as SvgText } from "react-native-svg";

import type { ProfileSessionHistoryItem } from "@relly/api-client";
import { duprToElo, eloToDupr, formatDupr, formatDuprValue } from "@relly/core";
import { borders, colors, spacing } from "@relly/design-tokens";
import { Card, RellyText } from "@/components/ui";
import { hardShadow } from "@/lib/hard-shadow";

type RatingTimeRange = "week" | "month" | "quarter" | "all";

const RATING_TIME_RANGES: readonly {
  readonly id: RatingTimeRange;
  readonly label: string;
  readonly shortLabel: string;
}[] = [
  { id: "week", label: "Week", shortLabel: "W" },
  { id: "month", label: "Month", shortLabel: "M" },
  { id: "quarter", label: "3 Months", shortLabel: "3M" },
  { id: "all", label: "All time", shortLabel: "All" },
];

interface YAxisTick {
  readonly dupr: number;
  readonly elo: number;
  readonly y: number;
  readonly label: string;
}

function computeYAxisTicks(
  minimumElo: number,
  maximumElo: number,
  spanElo: number,
): YAxisTick[] {
  const minDupr = eloToDupr(minimumElo);
  const maxDupr = eloToDupr(maximumElo);
  const candidateSteps = [0.05, 0.1, 0.2, 0.25, 0.5, 1.0];
  let bestStep = 0.25;
  let bestScore = Infinity;

  for (const step of candidateSteps) {
    const start = Math.ceil((minDupr + 0.001) / step) * step;
    const end = Math.floor((maxDupr - 0.001) / step) * step;
    const count = Math.round((end - start) / step) + 1;
    if (count >= 2) {
      const score = Math.abs(count - 4);
      if (score < bestScore) {
        bestScore = score;
        bestStep = step;
      }
    }
  }

  const start = Math.ceil((minDupr + 0.001) / bestStep) * bestStep;
  const end = Math.floor((maxDupr - 0.001) / bestStep) * bestStep;
  const count = Math.max(0, Math.round((end - start) / bestStep) + 1);

  const ticks: YAxisTick[] = [];
  for (let i = 0; i < count; i++) {
    const rawDupr = Number((start + i * bestStep).toFixed(3));
    const elo = duprToElo(rawDupr);
    const y = 180 - ((elo - minimumElo) / spanElo) * 155;
    const label = rawDupr % 1 === 0 ? rawDupr.toFixed(1) : formatDuprValue(rawDupr);
    ticks.push({ dupr: rawDupr, elo, y, label });
  }

  if (ticks.length === 0) {
    const midElo = (minimumElo + maximumElo) / 2;
    for (const elo of [minimumElo + spanElo * 0.25, midElo, minimumElo + spanElo * 0.75]) {
      const dupr = eloToDupr(elo);
      const y = 180 - ((elo - minimumElo) / spanElo) * 155;
      ticks.push({ dupr, elo, y, label: formatDupr(elo) });
    }
  }

  return ticks;
}

function filterHistoryByTimeRange(
  records: readonly ProfileSessionHistoryItem[],
  range: RatingTimeRange,
): ProfileSessionHistoryItem[] {
  if (range === "all") return [...records];
  const now = Date.now();
  const durationMs =
    range === "week"
      ? 7 * 24 * 60 * 60 * 1000
      : range === "month"
        ? 30 * 24 * 60 * 60 * 1000
        : 90 * 24 * 60 * 60 * 1000;
  const cutoff = now - durationMs;
  return records.filter((r) => new Date(r.startedAt).getTime() >= cutoff);
}

function formatDate(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function findClosestIndex(points: readonly { readonly x: number }[], svgX: number): number {
  if (points.length <= 1) return 0;
  let closest = 0;
  let minDist = Infinity;
  for (let i = 0; i < points.length; i++) {
    const dist = Math.abs(points[i]!.x - svgX);
    if (dist < minDist) {
      minDist = dist;
      closest = i;
    }
  }
  return closest;
}

/**
 * 1:1 interactive match of `apps/web/src/components/players/score-history-chart.tsx`:
 * - `[ W | M | 3M | All ]` timeframe switcher
 * - Y-axis DUPR ticks + dashed gridlines, black bottom axis, polyline, lime dots
 * - Interactive touch scrubber: tap or drag across the chart to inspect any session
 *   with a vertical dashed scrubber line, yellow active dot + black ring, floating
 *   white bordered shadowed tooltip, and bottom active rating readout.
 */
export function RatingHistoryChart({
  history,
}: {
  readonly history: readonly ProfileSessionHistoryItem[];
}) {
  const [timeRange, setTimeRange] = useState<RatingTimeRange>("all");
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);
  const [chartWidth, setChartWidth] = useState(320);
  const dragMovedRef = useRef(false);
  const grantXRef = useRef(0);

  const ordered = useMemo(
    () =>
      [...history].sort(
        (a, b) => new Date(a.startedAt).getTime() - new Date(b.startedAt).getTime(),
      ),
    [history],
  );

  const filtered = useMemo(
    () => filterHistoryByTimeRange(ordered, timeRange),
    [ordered, timeRange],
  );

  const startingDupr = ordered.length > 0 ? ordered[0]!.ratingBefore : null;
  const firstFilteredIndex = filtered.length > 0 ? ordered.indexOf(filtered[0]!) : -1;
  const baselineDuprBeforeFirst =
    firstFilteredIndex > 0 ? ordered[firstFilteredIndex - 1]!.ratingAfter : startingDupr;

  const eloValues = filtered.map((entry) => duprToElo(entry.ratingAfter));
  const rawMin = eloValues.length > 0 ? Math.min(...eloValues) : 800;
  const rawMax = eloValues.length > 0 ? Math.max(...eloValues) : 1200;
  const valueRange = rawMax - rawMin;
  const padding = Math.max(Math.round(valueRange * 0.15), 25);
  const minimum = rawMin - padding;
  const maximum = rawMax + padding;
  const span = Math.max(maximum - minimum, 50);

  const yTicks = useMemo(
    () => computeYAxisTicks(minimum, maximum, span),
    [minimum, maximum, span],
  );

  const points = useMemo(
    () =>
      eloValues.map((value, index) => ({
        x: filtered.length === 1 ? 200 : 48 + (index / (filtered.length - 1)) * 336,
        y: 180 - ((value - minimum) / span) * 155,
      })),
    [eloValues, filtered.length, minimum, span],
  );

  const chartHeight = Math.round((chartWidth * 214) / 400);
  const activeIndex = selectedIndex !== null && selectedIndex < filtered.length ? selectedIndex : null;
  const activeRecord = activeIndex !== null ? filtered[activeIndex]! : null;
  const activePoint = activeIndex !== null ? points[activeIndex]! : null;

  const firstDate = filtered.length > 0 ? formatDate(filtered[0]!.startedAt) : "";
  const lastDate = filtered.length > 0 ? formatDate(filtered[filtered.length - 1]!.startedAt) : "";

  function handleRangeChange(next: RatingTimeRange) {
    setTimeRange(next);
    setSelectedIndex(null);
  }

  function handleLayout(e: LayoutChangeEvent) {
    const w = e.nativeEvent.layout.width;
    if (w > 0 && Math.abs(w - chartWidth) > 1) {
      setChartWidth(w);
    }
  }

  function indexFromEvent(e: GestureResponderEvent): number | null {
    if (points.length === 0 || chartWidth <= 0) return null;
    const svgX = (e.nativeEvent.locationX / chartWidth) * 400;
    return findClosestIndex(points, svgX);
  }

  function handleResponderGrant(e: GestureResponderEvent) {
    dragMovedRef.current = false;
    grantXRef.current = e.nativeEvent.locationX;
    const idx = indexFromEvent(e);
    if (idx !== null) {
      setSelectedIndex(idx);
    }
  }

  function handleResponderMove(e: GestureResponderEvent) {
    if (Math.abs(e.nativeEvent.locationX - grantXRef.current) > 4) {
      dragMovedRef.current = true;
    }
    const idx = indexFromEvent(e);
    if (idx !== null) {
      setSelectedIndex(idx);
    }
  }

  // Tooltip horizontal clamping inside chart bounds
  const tooltipWidth = 148;
  const activePxX = activePoint ? (activePoint.x / 400) * chartWidth : 0;
  const activePxY = activePoint ? (activePoint.y / 214) * chartHeight : 0;
  const tooltipLeft = Math.max(
    4,
    Math.min(chartWidth - tooltipWidth - 4, activePxX - tooltipWidth / 2),
  );
  const arrowOffset = Math.max(
    14,
    Math.min(tooltipWidth - 14, activePxX - tooltipLeft),
  );
  const tooltipTop = Math.max(4, activePxY - 64);

  const rangeStartLabel =
    timeRange === "all" && startingDupr !== null
      ? formatDuprValue(startingDupr)
      : filtered.length > 0
        ? formatDuprValue(filtered[0]!.ratingAfter)
        : "—";
  const rangeEndLabel =
    filtered.length > 0 ? formatDuprValue(filtered[filtered.length - 1]!.ratingAfter) : "—";

  return (
    <Card style={styles.card}>
      <View style={styles.headerRow}>
        <RellyText variant="extrabold" style={styles.title}>
          Rating over time
        </RellyText>

        {history.length >= 2 ? (
          <View style={styles.rangeBar}>
            {RATING_TIME_RANGES.map((item) => {
              const active = timeRange === item.id;
              return (
                <Pressable
                  key={item.id}
                  onPress={() => handleRangeChange(item.id)}
                  accessibilityRole="button"
                  accessibilityLabel={item.label}
                >
                  <View style={[styles.rangeItem, active && styles.rangeItemActive]}>
                    <RellyText variant="bold" style={styles.rangeText}>
                      {item.shortLabel}
                    </RellyText>
                  </View>
                </Pressable>
              );
            })}
          </View>
        ) : null}
      </View>

      {history.length === 0 ? (
        <RellyText variant="body" style={styles.mutedCopy}>
          Your rating history will appear after your first session.
        </RellyText>
      ) : history.length === 1 && filtered.length === 1 ? (
        <View style={styles.singleSessionWrap}>
          <RellyText variant="bold" style={styles.singleSessionMain}>
            {formatDuprValue(startingDupr ?? history[0]!.ratingAfter)} →{" "}
            {formatDuprValue(history[0]!.ratingAfter)} rating after your first session.
          </RellyText>
          <RellyText variant="body" style={styles.mutedCopy}>
            Play another session to see your rating trend over time.
          </RellyText>
        </View>
      ) : filtered.length === 0 ? (
        <View style={styles.emptyRange}>
          <RellyText variant="bold" style={styles.mutedCopy}>
            No rating history in the selected time period.
          </RellyText>
        </View>
      ) : (
        <View>
          <View
            style={styles.chartTouchArea}
            onLayout={handleLayout}
            onStartShouldSetResponder={() => true}
            onMoveShouldSetResponder={() => true}
            onResponderTerminationRequest={() => false}
            onResponderGrant={handleResponderGrant}
            onResponderMove={handleResponderMove}
          >
            <Svg width={chartWidth} height={chartHeight} viewBox="0 0 400 214">
              {/* Y-axis ticks & dashed horizontal gridlines */}
              {yTicks.map((tick, i) => (
                <G key={`y-tick-${tick.label}-${i}`}>
                  <Line
                    x1={48}
                    y1={tick.y}
                    x2={384}
                    y2={tick.y}
                    stroke={colors.divider}
                    strokeDasharray="3 3"
                    strokeWidth={1}
                  />
                  <SvgText
                    x={42}
                    y={tick.y + 4}
                    textAnchor="end"
                    fontSize={12.5}
                    fontWeight="700"
                    fill="#404040"
                  >
                    {tick.label}
                  </SvgText>
                </G>
              ))}

              {/* Bottom X-axis line */}
              <Line x1={48} y1={180} x2={384} y2={180} stroke={colors.ink} strokeWidth={1.75} />

              {/* Rating polyline */}
              <Polyline
                points={points.map((p) => `${p.x},${p.y}`).join(" ")}
                fill="none"
                stroke={colors.ink}
                strokeWidth={2.25}
                strokeLinejoin="round"
                strokeLinecap="round"
              />

              {/* Vertical dashed scrubber line */}
              {activePoint ? (
                <Line
                  x1={activePoint.x}
                  y1={25}
                  x2={activePoint.x}
                  y2={180}
                  stroke={colors.ink}
                  strokeDasharray="3 3"
                  strokeWidth={1.5}
                  strokeOpacity={0.4}
                />
              ) : null}

              {/* Session points */}
              {points.map((point, index) => {
                const item = filtered[index]!;
                const isActive = activeIndex === index;
                const prevDupr =
                  index > 0 ? filtered[index - 1]!.ratingAfter : baselineDuprBeforeFirst;
                const ratingChanged =
                  prevDupr === null ? true : Math.abs(item.ratingAfter - prevDupr) >= 0.001;
                const showDot = ratingChanged || isActive;

                return (
                  <G key={`${item.sessionId}-${item.groupId}-${index}`}>
                    {isActive ? (
                      <Circle
                        cx={point.x}
                        cy={point.y}
                        r={7}
                        fill="none"
                        stroke={colors.ink}
                        strokeWidth={1.5}
                      />
                    ) : null}
                    {showDot ? (
                      <Circle
                        cx={point.x}
                        cy={point.y}
                        r={isActive ? 4.5 : 3.5}
                        fill={isActive ? colors.warning : colors.accent}
                        stroke={colors.ink}
                        strokeWidth={1.5}
                      />
                    ) : null}
                  </G>
                );
              })}

              {/* X-axis first & last date */}
              <SvgText x={48} y={202} fontSize={12} fontWeight="700" fill="#404040">
                {firstDate}
              </SvgText>
              {filtered.length > 1 ? (
                <SvgText
                  x={384}
                  y={202}
                  fontSize={12}
                  fontWeight="700"
                  textAnchor="end"
                  fill="#404040"
                >
                  {lastDate}
                </SvgText>
              ) : null}
            </Svg>

            {/* Floating shadowed tooltip matching `score-history-chart.tsx` */}
            {activeRecord && activePoint ? (
              <View
                pointerEvents="none"
                style={[
                  styles.tooltip,
                  {
                    width: tooltipWidth,
                    left: tooltipLeft,
                    top: tooltipTop,
                  },
                ]}
              >
                <View style={styles.tooltipRatingRow}>
                  <RellyText variant="display" style={styles.tooltipRating}>
                    {formatDuprValue(activeRecord.ratingAfter)}
                  </RellyText>
                  <RellyText variant="bold" style={styles.tooltipUnit}>
                    Rating
                  </RellyText>
                </View>
                <RellyText variant="bold" style={styles.tooltipDate} numberOfLines={1}>
                  {formatDate(activeRecord.startedAt)}
                </RellyText>
                <View style={[styles.tooltipArrow, { left: arrowOffset - 5 }]} />
              </View>
            ) : null}
          </View>

          {/* Footer summary bar */}
          <View style={styles.footerRow}>
            <RellyText variant="mono" style={styles.footerRange}>
              {rangeStartLabel} → {rangeEndLabel} rating
            </RellyText>
            {activeRecord ? (
              <RellyText variant="mono" style={styles.footerActive}>
                {formatDuprValue(activeRecord.ratingAfter)}{" "}
                <RellyText variant="body" style={styles.footerDate}>
                  ({formatDate(activeRecord.startedAt)})
                </RellyText>
              </RellyText>
            ) : filtered.length > 1 ? (
              <RellyText variant="body" style={styles.footerHint}>
                Swipe or tap to explore
              </RellyText>
            ) : null}
          </View>
        </View>
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: 10, borderRadius: 20 },
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
  },
  title: { fontSize: 15, color: colors.ink },
  rangeBar: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: colors.white,
    borderWidth: borders.default,
    borderColor: colors.ink,
    borderRadius: 10,
    padding: 3,
    gap: 2,
  },
  rangeItem: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: 6 },
  rangeItemActive: {
    backgroundColor: colors.accent,
    borderWidth: 1.5,
    borderColor: colors.ink,
  },
  rangeText: { fontSize: 12, color: colors.ink },
  mutedCopy: { fontSize: 13, lineHeight: 19, color: colors.mutedStrong },
  singleSessionWrap: { paddingVertical: 12, gap: 4 },
  singleSessionMain: { fontSize: 14, color: colors.ink },
  emptyRange: { paddingVertical: 24, alignItems: "center" },
  chartTouchArea: { position: "relative", overflow: "visible" },
  tooltip: {
    position: "absolute",
    backgroundColor: colors.white,
    borderWidth: 2,
    borderColor: colors.ink,
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 6,
    alignItems: "center",
    boxShadow: hardShadow(3),
    zIndex: 20,
  },
  tooltipRatingRow: { flexDirection: "row", alignItems: "baseline", gap: 4 },
  tooltipRating: { fontSize: 18, lineHeight: 20, color: colors.ink },
  tooltipUnit: { fontSize: 11, color: colors.mutedStrong },
  tooltipDate: { fontSize: 11, color: colors.mutedStrong, marginTop: 1 },
  tooltipArrow: {
    position: "absolute",
    bottom: -6,
    width: 10,
    height: 10,
    backgroundColor: colors.white,
    borderRightWidth: 2,
    borderBottomWidth: 2,
    borderColor: colors.ink,
    transform: [{ rotate: "45deg" }],
  },
  footerRow: {
    marginTop: 6,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: colors.divider,
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 6,
  },
  footerRange: { fontSize: 12, color: colors.ink },
  footerActive: { fontSize: 12, color: colors.ink },
  footerDate: { fontSize: 12, color: colors.mutedStrong },
  footerHint: { fontSize: 12, color: colors.mutedStrong },
});
