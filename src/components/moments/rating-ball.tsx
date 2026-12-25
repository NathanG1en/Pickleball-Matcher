"use client";

import { useEffect, useRef } from "react";
import { PickleballIcon } from "@/components/ui/icons";
import { claimOnce, prefersReducedMotion } from "./moment-art";
import { whenVisible } from "./when-visible";

type Point = { readonly x: number; readonly y: number };

/** Keyframes that carry the ball along the line at an even speed, ending at rest on the last point. */
export function rollKeyframes(points: readonly Point[]) {
  const last = points[points.length - 1];
  const lengths = points.map((point, i) => (i === 0 ? 0 : Math.hypot(point.x - points[i - 1].x, point.y - points[i - 1].y)));
  const total = lengths.reduce((sum, length) => sum + length, 0) || 1;
  let travelled = 0;
  return points.map((point, i) => {
    travelled += lengths[i];
    return {
      offset: i === points.length - 1 ? 1 : travelled / total,
      transform: `translate(${point.x - last.x}px, ${point.y - last.y}px) rotate(${(travelled - total) * 3}deg)`,
    };
  });
}

/** Marks the latest rating. The first time the chart is seen in a session, it rolls there along the line. */
export function RatingBall({ points }: { readonly points: readonly Point[] }) {
  const ref = useRef<SVGGElement>(null);
  const pointsRef = useRef(points);
  const last = points[points.length - 1];

  useEffect(() => {
    const ball = ref.current;
    if (!ball || prefersReducedMotion()) return;
    return whenVisible(ball, () => {
      if (claimOnce("pickleball:moment:rating-ball")) {
        ball.animate(rollKeyframes(pointsRef.current), { duration: 1300, easing: "cubic-bezier(0.45, 0, 0.25, 1)" });
      }
    });
  }, []);

  return (
    <g ref={ref} data-testid="rating-ball" aria-hidden="true" className="pointer-events-none" style={{ transformBox: "fill-box", transformOrigin: "center" }}>
      <PickleballIcon x={last.x - 8} y={last.y - 8} width="16" height="16" className="" />
    </g>
  );
}
