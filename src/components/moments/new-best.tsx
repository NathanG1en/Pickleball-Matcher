"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { prefersReducedMotion } from "./moment-art";
import { whenVisible } from "./when-visible";

export function dropMedal(rays: HTMLElement, medal: HTMLElement) {
  if (prefersReducedMotion()) return;
  medal.animate(
    [
      { opacity: 0, transform: "translateY(-46px) rotate(-14deg)", easing: "cubic-bezier(0.11, 0, 0.5, 0)" },
      { opacity: 1, transform: "translateY(0) rotate(7deg)", offset: 0.4, easing: "cubic-bezier(0.5, 1, 0.89, 1)" },
      { transform: "translateY(-7px) rotate(-4deg)", offset: 0.66, easing: "cubic-bezier(0.11, 0, 0.5, 0)" },
      { transform: "translateY(0) rotate(0deg)" },
    ],
    { duration: 700 },
  );
  rays.animate(
    [
      { opacity: 0, transform: "scale(0.6)" },
      { opacity: 1, transform: "scale(1)" },
    ],
    { duration: 320, delay: 280, easing: "cubic-bezier(0.23, 1, 0.32, 1)", fill: "backwards" },
  );
}

/** Drops the medal in when this device hasn't shown this personal best before. */
export function NewBest({ drillId, resultId, rays, medal, className }: {
  readonly drillId: string;
  readonly resultId: string;
  readonly rays: ReactNode;
  readonly medal: ReactNode;
  readonly className?: string;
}) {
  const raysRef = useRef<HTMLDivElement>(null);
  const medalRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const [raysEl, medalEl] = [raysRef.current, medalRef.current];
    if (!raysEl || !medalEl) return;
    return whenVisible(medalEl, () => {
      try {
        const key = `pickleball:best:${drillId}`;
        if (window.localStorage.getItem(key) === resultId) return;
        window.localStorage.setItem(key, resultId);
        dropMedal(raysEl, medalEl);
      } catch {
        // Without storage we can't tell a new best from an old one, so stay still.
      }
    });
  }, [drillId, resultId]);

  return (
    <div className={className}>
      <div ref={raysRef} className="absolute inset-0">{rays}</div>
      <div ref={medalRef} className="relative">{medal}</div>
    </div>
  );
}
