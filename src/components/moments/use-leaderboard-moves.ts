"use client";

import { useEffect, type RefObject } from "react";
import { prefersReducedMotion } from "./moment-art";
import { whenVisible } from "./when-visible";

/** Slides each row from the place it held in `previousIds` to where it is now. */
export function slideRows(list: HTMLElement, previousIds: readonly string[]) {
  if (prefersReducedMotion()) return;
  const rows = Array.from(list.querySelectorAll<HTMLElement>("[data-player-id]"));
  const tops = rows.map(row => row.offsetTop);
  rows.forEach((row, index) => {
    const before = previousIds.indexOf(row.dataset.playerId ?? "");
    if (before < 0 || before === index || before >= rows.length) return;
    const climbed = before > index;
    row.animate(
      [
        { transform: `translateY(${tops[before] - tops[index]}px)`, position: "relative", zIndex: climbed ? 1 : 0 },
        { transform: "translateY(0)", position: "relative", zIndex: climbed ? 1 : 0 },
      ],
      { duration: 700, delay: 250, easing: "cubic-bezier(0.65, 0, 0.35, 1)", fill: "backwards" },
    );
  });
}

/** Shows who moved since this device last saw the leaderboard. */
export function useLeaderboardMoves(ref: RefObject<HTMLElement | null>, groupId: string | undefined, order: string) {
  useEffect(() => {
    const list = ref.current;
    if (!list || !groupId || !order) return;
    return whenVisible(list, () => {
      try {
        const key = `pickleball:leaderboard:${groupId}`;
        const previous = window.localStorage.getItem(key);
        if (previous === order) return;
        window.localStorage.setItem(key, order);
        if (previous) slideRows(list, previous.split(","));
      } catch {
        // Without storage there is no earlier order to move from.
      }
    });
  }, [ref, groupId, order]);
}
