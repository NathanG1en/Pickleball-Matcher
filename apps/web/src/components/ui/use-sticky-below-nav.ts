"use client";

import { useEffect, useRef, useState } from "react";

export interface StickyBelowNav {
  /** Put on an empty element where the content sits in the page flow. */
  readonly sentinelRef: React.RefObject<HTMLDivElement | null>;
  /** The content has scrolled up to the site navigation and should be fixed beneath it. */
  readonly pinned: boolean;
  /** The navigation's bottom edge, for the fixed content's `top`. */
  readonly topOffset: number;
}

/**
 * Tracks whether content marked by `sentinelRef` has scrolled up under the site navigation, so it
 * can be fixed just below it. Only watches while `active`; `pinned` is false otherwise.
 */
export function useStickyBelowNav(active: boolean): StickyBelowNav {
  const sentinelRef = useRef<HTMLDivElement | null>(null);
  const [isPinned, setIsPinned] = useState(false);
  const [topOffset, setTopOffset] = useState(0);

  useEffect(() => {
    if (!active) return;
    const el = sentinelRef.current;
    if (!el) return;

    const updatePinned = () => {
      const node = sentinelRef.current;
      if (!node) return;
      const navEl = document.querySelector('nav[aria-label="Site navigation"]');
      const navBottom = navEl ? Math.max(0, Math.round(navEl.getBoundingClientRect().bottom)) : 0;
      setTopOffset(navBottom);
      setIsPinned(node.getBoundingClientRect().top <= navBottom);
    };

    const observer =
      typeof IntersectionObserver !== "undefined"
        ? new IntersectionObserver(() => updatePinned(), { threshold: [0, 1] })
        : null;
    observer?.observe(el);
    window.addEventListener("scroll", updatePinned, { passive: true });
    window.addEventListener("resize", updatePinned, { passive: true });
    return () => {
      observer?.disconnect();
      window.removeEventListener("scroll", updatePinned);
      window.removeEventListener("resize", updatePinned);
    };
  }, [active]);

  return { sentinelRef, pinned: active && isPinned, topOffset };
}
