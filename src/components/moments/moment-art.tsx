"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { whenVisible } from "./when-visible";

export const prefersReducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** True the first time a key is seen in this browser session; false when storage is unavailable. */
export function claimOnce(key: string): boolean {
  try {
    if (window.sessionStorage.getItem(key)) return false;
    window.sessionStorage.setItem(key, "played");
    return true;
  } catch {
    return false;
  }
}

/**
 * A small line drawing that plays once when it is first on screen and again on tap.
 * The drawing at rest is the last frame, so it reads the same with reduced motion.
 * Each scene sets its length with `--moment-ms` in moments.css.
 */
export function MomentArt({
  scene,
  label,
  width,
  height,
  onceKey,
  className = "",
  children,
}: {
  readonly scene: string;
  readonly label: string;
  readonly width: number;
  readonly height: number;
  /** When set, plays on its own only the first time this key appears in the browser session. */
  readonly onceKey?: string;
  readonly className?: string;
  readonly children: ReactNode;
}) {
  const artRef = useRef<SVGSVGElement>(null);

  const play = () => {
    const art = artRef.current;
    if (art && art.dataset.motion !== "play" && !prefersReducedMotion()) art.dataset.motion = "play";
  };

  useEffect(() => {
    const art = artRef.current;
    if (!art || prefersReducedMotion()) return;
    return whenVisible(art, () => {
      if (!onceKey || claimOnce(`pickleball:moment:${onceKey}`)) art.dataset.motion = "play";
    });
  }, [onceKey]);

  return (
    <button
      type="button"
      aria-label={label}
      aria-live="off"
      onClick={play}
      className={`inline-flex min-h-11 max-w-full shrink-0 cursor-pointer items-center justify-center rounded-lg border-0 bg-transparent p-0 text-ink touch-manipulation ${className}`}
    >
      <svg
        ref={artRef}
        width={width}
        height={height}
        viewBox={`0 0 ${width} ${height}`}
        className={`moment moment-${scene} pointer-events-none block h-auto max-w-full overflow-visible`}
        data-testid={`moment-${scene}`}
        data-motion="still"
        aria-hidden="true"
        focusable="false"
        onAnimationEnd={event => {
          if (event.animationName === "moment-clock") event.currentTarget.dataset.motion = "still";
        }}
      >
        {children}
      </svg>
    </button>
  );
}
