"use client";

import { useLayoutEffect, type RefObject } from "react";
import { claimOnce, prefersReducedMotion } from "./moment-art";

const STAGGER_MS = 35;
const MAX_STAGGER_MS = 350;

export function dealChips(container: HTMLElement) {
  if (prefersReducedMotion()) return;
  const chips = container.querySelectorAll<HTMLElement>("[data-deal-chip]");
  const step = Math.min(STAGGER_MS, MAX_STAGGER_MS / Math.max(1, chips.length));
  chips.forEach((chip, index) => {
    chip.animate(
      [
        { opacity: 0, transform: "translateY(-14px) rotate(-5deg)" },
        { opacity: 1, transform: "translateY(0) rotate(0deg)" },
      ],
      { duration: 240, delay: index * step, easing: "cubic-bezier(0.23, 1, 0.32, 1)", fill: "backwards" },
    );
  });
}

/** Deals the player chips onto the courts the first time a lineup is shown; never while editing it. */
export function useDealLineup(ref: RefObject<HTMLElement | null>, lineupKey: string, enabled: boolean) {
  useLayoutEffect(() => {
    if (enabled && ref.current && claimOnce(`pickleball:deal:${lineupKey}`)) dealChips(ref.current);
  }, [ref, lineupKey, enabled]);
}
