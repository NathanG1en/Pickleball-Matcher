"use client";

import { useEffect, useRef } from "react";
import { PickleballIcon } from "@/components/ui/icons";
import { claimOnce, prefersReducedMotion } from "./moment-art";
import { whenVisible } from "./when-visible";

const MAX_HOPS = 8;

/** Hops once for each week of the streak, the first time it is seen in a browser session. */
export function StreakBall({ weeks }: { readonly weeks: number }) {
  const ref = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const ball = ref.current;
    if (!ball || prefersReducedMotion()) return;
    return whenVisible(ball, () => {
      if (!claimOnce(`pickleball:moment:streak:${weeks}`)) return;
      ball.animate(
        [
          { transform: "translateY(0)", easing: "cubic-bezier(0.5, 1, 0.89, 1)" },
          { transform: "translateY(-10px)", easing: "cubic-bezier(0.11, 0, 0.5, 0)" },
          { transform: "translateY(0)" },
        ],
        { duration: 360, iterations: Math.min(weeks, MAX_HOPS) },
      );
    });
  }, [weeks]);

  return (
    <span ref={ref} aria-hidden="true" data-testid="streak-ball" className="inline-block">
      <PickleballIcon className="block h-5 w-5 text-ink" />
    </span>
  );
}
