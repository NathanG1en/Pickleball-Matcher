"use client";

import { useEffect, type RefObject } from "react";
import { prefersReducedMotion } from "./moment-art";
import { whenVisible } from "./when-visible";

/** Drops the month's activity marks into place in date order, each time a month is shown. */
export function useCalendarDrop(ref: RefObject<HTMLElement | null>, month: string) {
  useEffect(() => {
    const grid = ref.current;
    if (!grid || prefersReducedMotion()) return;
    return whenVisible(grid, () => {
      grid.querySelectorAll<HTMLElement>("[data-calendar-mark]").forEach((mark, index) => {
        mark.animate(
          [
            { opacity: 0, transform: "translateY(-12px)", easing: "cubic-bezier(0.11, 0, 0.5, 0)" },
            { opacity: 1, transform: "translateY(0)", offset: 0.6, easing: "cubic-bezier(0.5, 1, 0.89, 1)" },
            { transform: "translateY(-3px)", offset: 0.8, easing: "cubic-bezier(0.11, 0, 0.5, 0)" },
            { transform: "translateY(0)" },
          ],
          { duration: 360, delay: Math.min(index, 16) * 40, fill: "backwards" },
        );
      });
    });
  }, [ref, month]);
}
