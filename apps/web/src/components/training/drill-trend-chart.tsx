import React from "react";
import type { ChallengeTemplateRecord } from "@/lib/domain/types";
import {
  formatMetricValue,
  formatShortDate,
  type DailyBestPoint,
} from "@/lib/domain/training-history";

export interface DrillTrendChartProps {
  readonly challenge: Pick<
    ChallengeTemplateRecord,
    "trackingFormat" | "scoreUnit" | "higherIsBetter" | "defaultTargetGoal"
  >;
  readonly points: readonly DailyBestPoint[];
  readonly targetBenchmark?: number | null;
  readonly now?: Date;
}

const WIDTH = 340;
const HEIGHT = 186;
const PAD = { top: 34, right: 16, bottom: 26, left: 38 };

/**
 * Line chart of the best result per day. The x axis is scaled by date so gaps
 * between practice days are visible; the target benchmark is drawn as a dashed line.
 */
export function DrillTrendChart({
  challenge,
  points,
  targetBenchmark,
  now = new Date(),
}: DrillTrendChartProps) {
  if (points.length < 2) return null;

  const target = targetBenchmark ?? challenge.defaultTargetGoal ?? null;
  const values = points.map((p) => p.value);
  if (target !== null) values.push(target);

  const { min, max } = niceBounds(
    Math.min(...values),
    Math.max(...values),
    challenge.trackingFormat === "accuracy",
  );
  const mid = Math.round(((min + max) / 2) * 10) / 10;

  const t0 = points[0].date.getTime();
  const t1 = points[points.length - 1].date.getTime();
  const plotW = WIDTH - PAD.left - PAD.right;
  const plotH = HEIGHT - PAD.top - PAD.bottom;
  const x = (t: number) =>
    PAD.left + (t1 === t0 ? plotW / 2 : ((t - t0) / (t1 - t0)) * plotW);
  const y = (v: number) => PAD.top + (1 - (v - min) / (max - min)) * plotH;

  const coords = points.map((p) => ({ x: x(p.date.getTime()), y: y(p.value), point: p }));
  const linePath = coords
    .map((c, i) => `${i === 0 ? "M" : "L"}${c.x.toFixed(1)},${c.y.toFixed(1)}`)
    .join(" ");
  const baselineY = HEIGHT - PAD.bottom;
  const areaPath = `${linePath} L${coords[coords.length - 1].x.toFixed(1)},${baselineY.toFixed(1)} L${coords[0].x.toFixed(1)},${baselineY.toFixed(1)} Z`;

  const first = points[0];
  const last = points[points.length - 1];
  const midPoint = points.length >= 3 ? points[Math.floor(points.length / 2)] : null;
  const lastCoord = coords[coords.length - 1];

  const latestCallout = `${formatMetricValue(challenge, last.value)} · ${formatShortDate(last.date, now)}`;
  const calloutW = Math.min(plotW, Math.max(108, latestCallout.length * 6.2 + 20));
  const calloutX = Math.max(PAD.left, Math.min(WIDTH - PAD.right - calloutW, lastCoord.x - calloutW + 6));
  const calloutY = 4;

  const targetTagText = target !== null ? `Target: ${target}` : null;
  const targetY = target !== null ? y(target) : null;

  const label = `Best result per day from ${formatShortDate(first.date, now)} to ${formatShortDate(last.date, now)}: ${formatMetricValue(challenge, first.value)} to ${formatMetricValue(challenge, last.value)}${
    target !== null ? `. Target ${formatMetricValue(challenge, target)}` : ""
  }.`;

  const formatAxisTick = (v: number) =>
    challenge.trackingFormat === "accuracy"
      ? `${v}%`
      : challenge.trackingFormat === "timed"
      ? `${v}s`
      : `${v}`;

  return (
    <figure className="rounded-2xl border border-black/10 bg-canvas p-3">
      <svg
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        className="w-full h-auto overflow-visible"
        role="img"
        aria-label={label}
        data-testid="drill-trend-chart"
      >
        <defs>
          <linearGradient id="drill-trend-area-fill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--color-accent)" stopOpacity="0.4" />
            <stop offset="100%" stopColor="var(--color-accent)" stopOpacity="0.04" />
          </linearGradient>
        </defs>

        {/* Horizontal grid lines */}
        {[max, mid, min].map((tick) => {
          const ty = y(tick);
          return (
            <g key={tick}>
              <line
                x1={PAD.left}
                x2={WIDTH - PAD.right}
                y1={ty}
                y2={ty}
                stroke="var(--color-divider)"
                strokeWidth="1"
              />
              <text
                x={PAD.left - 8}
                y={ty + 3.5}
                textAnchor="end"
                className="fill-neutral-500"
                fontSize="10"
                fontWeight="700"
              >
                {formatAxisTick(tick)}
              </text>
            </g>
          );
        })}

        {/* Soft lime area under the curve */}
        <path d={areaPath} fill="url(#drill-trend-area-fill)" />

        {/* Dashed target line + inline target tag */}
        {target !== null && targetY !== null && targetTagText && (
          <g>
            <line
              x1={PAD.left}
              x2={WIDTH - PAD.right}
              y1={targetY}
              y2={targetY}
              stroke="var(--color-ink)"
              strokeOpacity="0.45"
              strokeWidth="1.5"
              strokeDasharray="4 4"
            />
            <rect
              x={WIDTH - PAD.right - 68}
              y={Math.max(PAD.top, targetY - 19)}
              width={68}
              height={16}
              rx={5}
              fill="var(--color-accent-soft)"
              stroke="var(--color-ink)"
              strokeWidth="1"
            />
            <text
              x={WIDTH - PAD.right - 34}
              y={Math.max(PAD.top, targetY - 19) + 11.5}
              textAnchor="middle"
              className="fill-black"
              fontSize="9.5"
              fontWeight="800"
            >
              {targetTagText}
            </text>
          </g>
        )}

        {/* Latest point dark callout */}
        <g>
          <rect
            x={calloutX}
            y={calloutY}
            width={calloutW}
            height={20}
            rx={6}
            fill="var(--color-ink)"
          />
          <text
            x={calloutX + calloutW / 2}
            y={calloutY + 13.5}
            textAnchor="middle"
            className="fill-accent"
            fontSize="10"
            fontWeight="800"
          >
            {latestCallout}
          </text>
        </g>

        {/* Trend line and points */}
        <path
          d={linePath}
          fill="none"
          stroke="var(--color-ink)"
          strokeWidth="2.25"
          strokeLinejoin="round"
          strokeLinecap="round"
        />
        {coords.map((c, idx) => {
          const isLast = idx === coords.length - 1;
          return (
            <circle
              key={c.point.dayKey}
              cx={c.x}
              cy={c.y}
              r={isLast ? 5.5 : 4}
              fill={isLast ? "var(--color-accent)" : "var(--color-surface)"}
              stroke="var(--color-ink)"
              strokeWidth={isLast ? 2.25 : 2}
            />
          );
        })}

        {/* X axis labels */}
        <text
          x={PAD.left}
          y={HEIGHT - 6}
          textAnchor="start"
          className="fill-neutral-600"
          fontSize="10"
          fontWeight="700"
        >
          {formatShortDate(first.date, now)}
        </text>
        {midPoint && (
          <text
            x={x(midPoint.date.getTime())}
            y={HEIGHT - 6}
            textAnchor="middle"
            className="fill-neutral-600"
            fontSize="10"
            fontWeight="700"
          >
            {formatShortDate(midPoint.date, now)}
          </text>
        )}
        <text
          x={WIDTH - PAD.right}
          y={HEIGHT - 6}
          textAnchor="end"
          className="fill-neutral-600"
          fontSize="10"
          fontWeight="700"
        >
          {formatShortDate(last.date, now)}
        </text>
      </svg>
    </figure>
  );
}

/** Expands [low, high] outward to round steps so axis labels read cleanly (e.g. 50%–85%). */
function niceBounds(low: number, high: number, isPercent: boolean): { min: number; max: number } {
  let span = high - low;
  if (span === 0) span = Math.max(1, Math.abs(high) * 0.2);
  const rough = span / 4;
  const step = [0.5, 1, 2, 5, 10, 20, 25, 50, 100, 200, 500].find((st) => st >= rough) ?? 1000;
  let min = Math.floor((low - span * 0.08) / step) * step;
  let max = Math.ceil((high + span * 0.08) / step) * step;
  min = Math.max(0, min);
  if (isPercent) max = Math.min(100, max);
  if (max <= min) max = min + step;
  return { min, max };
}
