"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";

const MAX_CHIP_ROWS = 3;

/**
 * Caps a wrapping row of chips to three rows, measured so it adapts to name lengths (#233).
 * Chips carry `data-chip`; the "+N more" toggle carries `data-chip-toggle`. The measurement is
 * keyed by `layoutKey`, so it reruns when the chips' content changes, and resets on resize.
 */
export function useChipOverflow<T>(items: readonly T[], layoutKey: string) {
  const [chipsExpanded, setChipsExpanded] = useState(false);
  const chipsRef = useRef<HTMLDivElement>(null);
  const [chipLayout, setChipLayout] = useState<{ key: string; limit: number | null }>({ key: "", limit: null });

  const chipLimit = chipLayout.key === layoutKey ? chipLayout.limit : null;
  const chipOverflowed = chipLayout.key === layoutKey && chipLayout.limit !== null;
  const visibleItems = chipsExpanded || chipLimit === null ? items : items.slice(0, chipLimit);

  useLayoutEffect(() => {
    const el = chipsRef.current;
    if (!el || chipsExpanded) return;
    const chips = Array.from(el.querySelectorAll<HTMLElement>("[data-chip]"));
    if (chips.length === 0) return;
    const rowTops: number[] = [];
    const rowOf = (node: HTMLElement) => {
      const top = node.offsetTop;
      let idx = rowTops.findIndex((t) => Math.abs(t - top) < 4);
      if (idx < 0) {
        rowTops.push(top);
        idx = rowTops.length - 1;
      }
      return idx;
    };
    const rows = chips.map(rowOf);
    const toggle = el.querySelector<HTMLElement>("[data-chip-toggle]");
    if (chipLimit === null) {
      if (rows[rows.length - 1] < MAX_CHIP_ROWS) return;
      const firstHidden = rows.findIndex((r) => r >= MAX_CHIP_ROWS);
      setChipLayout({ key: layoutKey, limit: Math.max(1, firstHidden) });
    } else if (toggle && rowOf(toggle) >= MAX_CHIP_ROWS && chipLimit > 1) {
      setChipLayout({ key: layoutKey, limit: chipLimit - 1 });
    }
  }, [chipsExpanded, chipLimit, layoutKey]);

  useEffect(() => {
    if (chipsExpanded) return;
    const reset = () => setChipLayout({ key: "", limit: null });
    window.addEventListener("resize", reset);
    return () => window.removeEventListener("resize", reset);
  }, [chipsExpanded]);

  return {
    chipsRef,
    chipsExpanded,
    toggleChips: () => setChipsExpanded((prev) => !prev),
    visibleItems,
    chipOverflowed,
  };
}
