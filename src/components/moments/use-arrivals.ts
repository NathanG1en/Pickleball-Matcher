"use client";

import { useLayoutEffect, useRef, type RefObject } from "react";
import { prefersReducedMotion } from "./moment-art";

/** Drops in the chips of players who check in while you watch; expanding the list doesn't count. */
export function useArrivals(ref: RefObject<HTMLElement | null>, count: number) {
  const seen = useRef<{ ids: Set<string>; count: number } | null>(null);

  useLayoutEffect(() => {
    const chips = Array.from(ref.current?.querySelectorAll<HTMLElement>("[data-chip]") ?? []);
    const before = seen.current;
    seen.current = { ids: new Set([...(before?.ids ?? []), ...chips.map(chip => chip.dataset.chip ?? "")]), count };
    if (!before || count <= before.count || prefersReducedMotion()) return;
    chips
      .filter(chip => !before.ids.has(chip.dataset.chip ?? ""))
      .forEach((chip, index) => {
        chip.animate(
          [
            { opacity: 0, transform: "translateY(-18px)", easing: "cubic-bezier(0.11, 0, 0.5, 0)" },
            { opacity: 1, transform: "translateY(0)", offset: 0.5, easing: "cubic-bezier(0.5, 1, 0.89, 1)" },
            { transform: "translateY(-4px)", offset: 0.75, easing: "cubic-bezier(0.11, 0, 0.5, 0)" },
            { transform: "translateY(0)" },
          ],
          { duration: 420, delay: Math.min(index, 6) * 50, fill: "backwards" },
        );
      });
  });
}
