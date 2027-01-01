"use client";

import { useEffect, useRef, useState } from "react";
import { SegmentedTabs, type SegmentedTabItem } from "@/components/ui";
import { resolveTouchDragMove } from "@/components/ui/touch-swipe";
import type { PlayerSessionHistoryRecord } from "@/lib/domain/types";
import {
  eloToDupr,
  duprToElo,
  formatDupr,
  formatDuprValue,
} from "@/lib/domain/rating-display";
import { useHydrated } from "@/lib/utils/hydration";

export const MOUSE_DRAG_THRESHOLD_PX = 4;

export function hasExceededMouseDragThreshold(
  startX: number,
  startY: number,
  currentX: number,
  currentY: number
): boolean {
  return Math.hypot(currentX - startX, currentY - startY) > MOUSE_DRAG_THRESHOLD_PX;
}

export function computePointHitRadius(pointCount: number): number {
  if (pointCount <= 1) return 16;
  const stepX = 336 / (pointCount - 1);
  return Math.max(4, Math.min(16, stepX / 2));
}

export function findClosestSessionIndex(
  points: readonly { readonly x: number }[],
  svgX: number
): number {
  if (points.length <= 1) return 0;
  let closestIndex = 0;
  let minDistance = Infinity;
  for (let i = 0; i < points.length; i++) {
    const distance = Math.abs(points[i].x - svgX);
    if (distance < minDistance) {
      minDistance = distance;
      closestIndex = i;
    }
  }
  return closestIndex;
}

export function calculateSvgXFromClientX(
  clientX: number,
  boundingClientRect: { readonly left: number; readonly width: number }
): number {
  if (boundingClientRect.width <= 0) return 200;
  const relX = (clientX - boundingClientRect.left) / boundingClientRect.width;
  return relX * 400;
}

export interface YAxisTick {
  readonly dupr: number;
  readonly elo: number;
  readonly y: number;
  readonly label: string;
}

export function computeYAxisTicks(
  minimumElo: number,
  maximumElo: number,
  spanElo: number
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
    const label =
      rawDupr % 1 === 0 ? rawDupr.toFixed(1) : formatDuprValue(rawDupr);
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

export type RatingTimeRange = "week" | "month" | "quarter" | "all";

export const RATING_TIME_RANGES: readonly {
  readonly id: RatingTimeRange;
  readonly label: string;
  readonly shortLabel: string;
}[] = [
  { id: "week", label: "Week", shortLabel: "W" },
  { id: "month", label: "Month", shortLabel: "M" },
  { id: "quarter", label: "3 Months", shortLabel: "3M" },
  { id: "all", label: "All time", shortLabel: "All" },
];

const RATING_RANGE_TAB_ITEMS: readonly SegmentedTabItem<RatingTimeRange>[] =
  RATING_TIME_RANGES.map((item) => ({
    value: item.id,
    label: item.shortLabel,
    ariaLabel: item.label,
    testId: `rating-range-${item.id}`,
  }));

export function filterHistoryByTimeRange(
  records: readonly PlayerSessionHistoryRecord[],
  range: RatingTimeRange,
  referenceDate: Date = new Date()
): PlayerSessionHistoryRecord[] {
  if (range === "all") return [...records];
  const refTime = referenceDate.getTime();
  let durationMs: number;
  switch (range) {
    case "week":
      durationMs = 7 * 24 * 60 * 60 * 1000;
      break;
    case "month":
      durationMs = 30 * 24 * 60 * 60 * 1000;
      break;
    case "quarter":
      durationMs = 90 * 24 * 60 * 60 * 1000;
      break;
  }
  const cutoff = refTime - durationMs;
  return records.filter((r) => new Date(r.startedAt).getTime() >= cutoff);
}

function formatDate(date: Date | string, isHydrated: boolean): string {
  if (!isHydrated) return "";
  const d = date instanceof Date ? date : new Date(date);
  return d.toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

export interface ScoreHistoryChartProps {
  readonly history: readonly PlayerSessionHistoryRecord[];
  readonly title?: string | null;
  readonly initialTimeRange?: RatingTimeRange;
  readonly referenceDate?: Date;
  /** Rating before the first session; the "All" range is measured from here. */
  readonly startingRating?: number | null;
}

export function ScoreHistoryChart({
  history,
  title = "Rating over time",
  initialTimeRange = "all",
  referenceDate,
  startingRating = null,
}: ScoreHistoryChartProps) {
  const isHydrated = useHydrated();
  const [timeRange, setTimeRange] = useState<RatingTimeRange>(initialTimeRange);
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const chartAreaRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);

  const isMouseDownRef = useRef(false);
  const isDraggingRef = useRef(false);
  const hasDraggedRef = useRef(false);
  const hasDraggedResetTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const startXRef = useRef(0);
  const startYRef = useRef(0);
  const isTouchRef = useRef(false);
  const touchPendingRef = useRef(false);
  const isScrollingRef = useRef(false);

  const clearHasDraggedResetTimer = () => {
    if (hasDraggedResetTimerRef.current !== null) {
      clearTimeout(hasDraggedResetTimerRef.current);
      hasDraggedResetTimerRef.current = null;
    }
  };

  const scheduleHasDraggedReset = () => {
    clearHasDraggedResetTimer();
    hasDraggedResetTimerRef.current = setTimeout(() => {
      hasDraggedRef.current = false;
      hasDraggedResetTimerRef.current = null;
    }, 100);
  };

  useEffect(() => clearHasDraggedResetTimer, []);

  const handleRangeChange = (range: RatingTimeRange) => {
    setTimeRange(range);
    setHoveredIndex(null);
    setSelectedIndex(null);
  };

  useEffect(() => {
    if (selectedIndex === null) return;
    const handlePointerDown = (event: MouseEvent | TouchEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setSelectedIndex(null);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setSelectedIndex(null);
        setHoveredIndex(null);
        if (typeof document !== "undefined" && (document.activeElement instanceof HTMLElement || document.activeElement instanceof SVGElement)) {
          document.activeElement.blur();
        }
      }
    };
    document.addEventListener("pointerdown", handlePointerDown);
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [selectedIndex]);

  const ordered = [...history].sort(
    (a, b) => new Date(a.startedAt).getTime() - new Date(b.startedAt).getTime()
  );

  const filtered = filterHistoryByTimeRange(ordered, timeRange, referenceDate);

  // Baseline rating before the first point in the filtered window (used to know if day 0 changed).
  const firstFilteredIndex = filtered.length > 0 ? ordered.indexOf(filtered[0]) : -1;
  const baselineBeforeFirst =
    firstFilteredIndex > 0
      ? ordered[firstFilteredIndex - 1].rating
      : startingRating;

  const values = filtered.map((entry) => entry.rating);
  const rawMin = values.length > 0 ? Math.min(...values) : 800;
  const rawMax = values.length > 0 ? Math.max(...values) : 1_200;
  const valueRange = rawMax - rawMin;
  const padding = Math.max(Math.round(valueRange * 0.15), 25);
  const minimum = rawMin - padding;
  const maximum = rawMax + padding;
  const span = Math.max(maximum - minimum, 50);

  const yTicks = computeYAxisTicks(minimum, maximum, span);

  const points = values.map((value, index) => ({
    x: filtered.length === 1 ? 200 : 48 + (index / (filtered.length - 1)) * 336,
    y: 180 - ((value - minimum) / span) * 155,
  }));
  const pointHitRadius = computePointHitRadius(points.length);
  const hasInteractiveChart =
    filtered.length > 0 && !(history.length === 1 && filtered.length === 1);

  const activeIndex = hoveredIndex ?? selectedIndex;
  const activeRecord = activeIndex !== null && activeIndex < filtered.length ? filtered[activeIndex] : null;
  const activePoint = activeIndex !== null && activeIndex < points.length ? points[activeIndex] : null;

  let xTranslate = "-50%";
  let arrowLeft = "50%";
  if (activePoint) {
    const xPercent = (activePoint.x / 400) * 100;
    if (xPercent < 20) {
      xTranslate = "-12%";
      arrowLeft = "12%";
    } else if (xPercent > 80) {
      xTranslate = "-88%";
      arrowLeft = "88%";
    }
  }

  const firstDate = filtered.length > 0 ? formatDate(filtered[0].startedAt, isHydrated) : "";
  const lastDate = filtered.length > 0 ? formatDate(filtered.at(-1)!.startedAt, isHydrated) : "";

  const getIndexFromClientX = (clientX: number): number | null => {
    if (!svgRef.current || filtered.length === 0) return null;
    const rect = svgRef.current.getBoundingClientRect();
    const svgX = calculateSvgXFromClientX(clientX, rect);
    return findClosestSessionIndex(points, svgX);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (filtered.length === 0) return;
    if (e.pointerType === "mouse" && e.button !== 0) return;

    clearHasDraggedResetTimer();
    startXRef.current = e.clientX;
    startYRef.current = e.clientY;
    hasDraggedRef.current = false;
    isScrollingRef.current = false;

    if (e.pointerType === "mouse") {
      isTouchRef.current = false;
      touchPendingRef.current = false;
      isMouseDownRef.current = true;
      isDraggingRef.current = false;
    } else {
      isMouseDownRef.current = false;
      isTouchRef.current = true;
      touchPendingRef.current = true;
      isDraggingRef.current = false;
      setHoveredIndex(null);
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (filtered.length === 0) return;

    if (e.pointerType !== "mouse") {
      if (!resolveTouchDragMove(e.clientX, e.clientY, {
        isTouchRef,
        isScrollingRef,
        touchPendingRef,
        isDraggingRef,
        hasDraggedRef,
        startXRef,
        startYRef,
      })) {
        return;
      }

      if (isDraggingRef.current) {
        hasDraggedRef.current = true;
        setHoveredIndex(null);
        try {
          if (!e.currentTarget.hasPointerCapture?.(e.pointerId)) {
            e.currentTarget.setPointerCapture(e.pointerId);
          }
        } catch {
          // Ignore if pointer capture unsupported
        }
        const idx = getIndexFromClientX(e.clientX);
        if (idx !== null) {
          setSelectedIndex(idx);
        }
      }
      return;
    }

    // Mouse movement
    if (isMouseDownRef.current) {
      if (
        !isDraggingRef.current &&
        hasExceededMouseDragThreshold(
          startXRef.current,
          startYRef.current,
          e.clientX,
          e.clientY
        )
      ) {
        isDraggingRef.current = true;
        hasDraggedRef.current = true;
        setHoveredIndex(null);
        try {
          if (!e.currentTarget.hasPointerCapture?.(e.pointerId)) {
            e.currentTarget.setPointerCapture(e.pointerId);
          }
        } catch {
          // Ignore if pointer capture unsupported
        }
      }

      if (isDraggingRef.current) {
        const idx = getIndexFromClientX(e.clientX);
        if (idx !== null) {
          setSelectedIndex(idx);
        }
      }
      return;
    }

    const idx = getIndexFromClientX(e.clientX);
    if (idx !== null) {
      setHoveredIndex(idx);
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    isMouseDownRef.current = false;

    if (isTouchRef.current) {
      if (isScrollingRef.current) {
        isScrollingRef.current = false;
        touchPendingRef.current = false;
        isDraggingRef.current = false;
        isTouchRef.current = false;
        return;
      }

      if (isDraggingRef.current) {
        try {
          if (e.currentTarget.hasPointerCapture?.(e.pointerId)) {
            e.currentTarget.releasePointerCapture(e.pointerId);
          }
        } catch {
          // Ignore
        }
        isDraggingRef.current = false;
        scheduleHasDraggedReset();
      }

      touchPendingRef.current = false;
      isScrollingRef.current = false;
      isTouchRef.current = false;
      return;
    }

    if (isDraggingRef.current) {
      try {
        if (e.currentTarget.hasPointerCapture?.(e.pointerId)) {
          e.currentTarget.releasePointerCapture(e.pointerId);
        }
      } catch {
        // Ignore
      }
      isDraggingRef.current = false;
      scheduleHasDraggedReset();
    }
  };

  const handlePointerCancel = (e: React.PointerEvent<HTMLDivElement>) => {
    const wasDragging = isDraggingRef.current;
    if (wasDragging) {
      try {
        if (e.currentTarget.hasPointerCapture?.(e.pointerId)) {
          e.currentTarget.releasePointerCapture(e.pointerId);
        }
      } catch {
        // Ignore
      }
    }
    isMouseDownRef.current = false;
    isDraggingRef.current = false;
    isTouchRef.current = false;
    touchPendingRef.current = false;
    isScrollingRef.current = false;
    if (wasDragging) {
      scheduleHasDraggedReset();
    }
  };

  const handlePointerLeave = () => {
    if (!isDraggingRef.current) {
      setHoveredIndex(null);
    }
  };

  const handleChartClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (hasDraggedRef.current) {
      clearHasDraggedResetTimer();
      hasDraggedRef.current = false;
      return;
    }
    const idx = getIndexFromClientX(e.clientX);
    if (idx !== null) {
      setSelectedIndex((prev) => (prev === idx ? null : idx));
    }
  };

  useEffect(() => {
    if (!hasInteractiveChart) return;
    const el = chartAreaRef.current;
    if (!el) return;

    let touchStartX = 0;
    let touchStartY = 0;
    let isSwiping = false;

    const onTouchStart = (e: TouchEvent) => {
      if (e.touches.length !== 1) return;
      touchStartX = e.touches[0].clientX;
      touchStartY = e.touches[0].clientY;
      isSwiping = false;
    };

    const onTouchMove = (e: TouchEvent) => {
      if (e.touches.length !== 1) return;
      const touch = e.touches[0];
      const dx = Math.abs(touch.clientX - touchStartX);
      const dy = Math.abs(touch.clientY - touchStartY);

      if (!isSwiping && dx > dy && dx > 6) {
        isSwiping = true;
      }

      if (isSwiping && e.cancelable) {
        e.preventDefault();
      }
    };

    el.addEventListener("touchstart", onTouchStart, { passive: true });
    el.addEventListener("touchmove", onTouchMove, { passive: false });

    return () => {
      el.removeEventListener("touchstart", onTouchStart);
      el.removeEventListener("touchmove", onTouchMove);
    };
  }, [hasInteractiveChart]);

  return (
    <div ref={containerRef} className="relative space-y-1">
      <div className="flex items-center justify-between gap-2">
        {title ? (
          <h2 className="font-subtitle text-sm sm:text-base font-extrabold text-black">
            {title}
          </h2>
        ) : (
          <div />
        )}

        {history.length >= 2 && (
          <SegmentedTabs
            size="xs"
            fullWidth={false}
            ariaLabel="Filter rating timeline"
            dataTestId="rating-timeline-filter"
            items={RATING_RANGE_TAB_ITEMS}
            value={timeRange}
            onChange={handleRangeChange}
          />
        )}
      </div>

      {history.length === 0 ? (
        <p className="text-xs font-semibold text-neutral-600">
          Your rating history will appear after your first session.
        </p>
      ) : history.length === 1 && filtered.length === 1 ? (
        // One session is a starting point, not a trend: say it in words instead of a one-dot chart.
        <div className="py-4" data-testid="rating-chart-first-session">
          <p className="text-sm font-bold text-black">
            {formatDupr(startingRating ?? history[0].rating)} → {formatDupr(history[0].rating)} rating after your first session.
          </p>
          <p className="mt-1 text-xs font-semibold text-neutral-600">Play another session to see your rating trend over time.</p>
        </div>
      ) : filtered.length === 0 ? (
        <div className="py-8 text-center" data-testid="rating-chart-empty-range">
          <p className="text-xs font-bold text-neutral-600">
            No rating history in the selected time period.
          </p>
        </div>
      ) : (
        <div>
          <div
            ref={chartAreaRef}
            data-testid="rating-chart-scrubber"
            className="relative touch-pan-y select-none cursor-pointer"
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerCancel}
            onLostPointerCapture={handlePointerCancel}
            onPointerLeave={handlePointerLeave}
            onClick={handleChartClick}
          >
            <svg
              ref={svgRef}
              viewBox="0 0 400 214"
              role="img"
              aria-label={`Rating history from ${formatDupr(values[0])} to ${formatDupr(values.at(-1)!)}`}
              className="w-full overflow-visible touch-pan-y select-none"
            >
              {/* Y-axis labels and dashed horizontal grid lines */}
              {yTicks.map((tick, i) => (
                <g key={`y-tick-${tick.label}-${i}`} data-testid={`rating-y-tick-${i}`}>
                  <line
                    x1="48"
                    y1={tick.y}
                    x2="384"
                    y2={tick.y}
                    stroke="var(--color-divider)"
                    strokeDasharray="3 3"
                    strokeWidth="1"
                  />
                  <text
                    x="42"
                    y={tick.y + 4}
                    textAnchor="end"
                    fontSize="12.5"
                    fontWeight="700"
                    className="font-mono fill-neutral-700"
                  >
                    {tick.label}
                  </text>
                </g>
              ))}

              <line x1="48" y1="180" x2="384" y2="180" stroke="black" strokeWidth="1.75" />
              <polyline
                points={points.map((point) => `${point.x},${point.y}`).join(" ")}
                fill="none"
                stroke="var(--color-ink)"
                strokeWidth="2.25"
                strokeLinejoin="round"
                strokeLinecap="round"
              />

              {/* Vertical scrubber line indicator */}
              {activePoint && (
                <line
                  data-testid="rating-scrubber-line"
                  x1={activePoint.x}
                  y1="25"
                  x2={activePoint.x}
                  y2="180"
                  stroke="black"
                  strokeDasharray="3 3"
                  strokeWidth="1.5"
                  strokeOpacity="0.4"
                  className="pointer-events-none"
                />
              )}

              {points.map((point, index) => {
                const item = filtered[index];
                const isActive = activeIndex === index;
                const isSelected = selectedIndex === index;
                const prevRating = index > 0 ? filtered[index - 1].rating : baselineBeforeFirst;
                const ratingChanged =
                  prevRating === null ? true : Math.abs(item.rating - prevRating) >= 0.001;
                const showDot = ratingChanged || isActive;
                const pointDate = formatDate(item.startedAt, isHydrated);
                const pointRating = formatDupr(item.rating);

                return (
                  <g
                    key={`${item.sessionId}-${item.groupId}`}
                    tabIndex={0}
                    role="button"
                    data-testid={`rating-point-${index}`}
                    aria-label={`Rating ${pointRating} on ${pointDate}`}
                    aria-pressed={isSelected}
                    className="cursor-pointer outline-none focus-visible:outline-2 focus-visible:outline-black focus-visible:outline-offset-2"
                    onPointerEnter={(e) => {
                      if (e.pointerType === "mouse" && !isDraggingRef.current) {
                        setHoveredIndex(index);
                      }
                    }}
                    onClick={(e) => {
                      e.stopPropagation();
                      if (hasDraggedRef.current) {
                        clearHasDraggedResetTimer();
                        hasDraggedRef.current = false;
                        return;
                      }
                      setSelectedIndex((prev) => (prev === index ? null : index));
                    }}
                    onFocus={() => setHoveredIndex(index)}
                    onBlur={() => setHoveredIndex(null)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        setSelectedIndex((prev) => (prev === index ? null : index));
                      }
                    }}
                  >
                    <title>{`${pointRating} Rating - ${pointDate}`}</title>
                    {/* Invisible enlarged hit target sized so dense points never overlap neighbors */}
                    <circle cx={point.x} cy={point.y} r={pointHitRadius} fill="transparent" />

                    {/* Ring indicator when active */}
                    {isActive && (
                      <circle
                        cx={point.x}
                        cy={point.y}
                        r="7"
                        fill="none"
                        stroke="black"
                        strokeWidth="1.5"
                      />
                    )}

                    {/* Visible lime dot only when rating changed on this session (or while actively hovered/selected) */}
                    {showDot && (
                      <circle
                        data-testid={`rating-dot-${index}`}
                        cx={point.x}
                        cy={point.y}
                        r={isActive ? "4.5" : "3.5"}
                        fill={isActive ? "var(--color-warning)" : "var(--color-accent)"}
                        stroke="black"
                        strokeWidth="1.5"
                      />
                    )}
                  </g>
                );
              })}

              <text x="48" y="202" fontSize="12" fontWeight="700" className="font-mono fill-neutral-700">
                {firstDate}
              </text>
              {filtered.length > 1 && (
                <text x="384" y="202" fontSize="12" fontWeight="700" textAnchor="end" className="font-mono fill-neutral-700">
                  {lastDate}
                </text>
              )}
            </svg>

            {/* Floating tooltip positioned higher above the dot */}
            {activeRecord && activePoint && (
              // ui-audit-ignore-next-line: floating chart hover tooltip
              <div
                role="tooltip"
                data-testid="rating-tooltip"
                className="pointer-events-none absolute z-30 flex flex-col items-center rounded-xl border-2 border-black bg-white px-3 py-1.5 text-center shadow-[3px_3px_0px_0px_#000] whitespace-nowrap tooltip-animate"
                style={{
                  left: `${(activePoint.x / 400) * 100}%`,
                  top: `${(activePoint.y / 214) * 100}%`,
                  transform: `translate(${xTranslate}, calc(-100% - 24px))`,
                }}
              >
                <div data-testid="tooltip-rating" className="font-display text-base font-black text-black leading-tight">
                  {formatDupr(activeRecord.rating)}{" "}
                  <span className="text-xs font-bold text-neutral-600">Rating</span>
                </div>
                <div data-testid="tooltip-date" className="text-xs font-bold text-neutral-600 leading-tight mt-0.5">
                  {formatDate(activeRecord.startedAt, isHydrated)}
                </div>

                {/* Tooltip pointer arrow pointing to the dot */}
                <div
                  className="absolute -bottom-1.5 h-2.5 w-2.5 rotate-45 border-b-2 border-r-2 border-black bg-white"
                  style={{ left: arrowLeft, transform: "translateX(-50%) rotate(45deg)" }}
                />
              </div>
            )}
          </div>

          <div className="mt-2 border-t border-divider pt-3 flex flex-wrap items-center justify-between gap-2 font-mono text-xs font-bold text-black">
            <p>
              {formatDupr(timeRange === "all" && startingRating !== null ? startingRating : values[0])} → {formatDupr(values.at(-1)!)} rating
            </p>
            {activeRecord ? (
              <p data-testid="active-rating-details" className="text-black font-black">
                <span>{formatDupr(activeRecord.rating)} rating</span>
                <span className="text-neutral-600 font-bold ml-1.5">
                  ({formatDate(activeRecord.startedAt, isHydrated)})
                </span>
              </p>
            ) : filtered.length > 1 ? (
              <p className="font-sans text-xs font-semibold text-neutral-600">
                Swipe or hover to explore
              </p>
            ) : null}
          </div>
        </div>
      )}
    </div>
  );
}
