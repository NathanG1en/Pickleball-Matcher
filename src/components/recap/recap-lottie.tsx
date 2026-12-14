"use client";

import { useEffect, useRef } from "react";

interface RecapLottieProps {
  readonly animationData: object;
  readonly className?: string;
}

/**
 * Plays a Lottie animation. lottie-web touches `document` when it loads, so it
 * is imported in an effect, on the client only. Under reduced motion the first
 * frame is shown and nothing plays.
 */
export function RecapLottie({ animationData, className }: RecapLottieProps) {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    let cancelled = false;
    let destroy: (() => void) | undefined;

    void import("lottie-web").then(({ default: lottie }) => {
      if (cancelled) return;
      const reduceMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
      const animation = lottie.loadAnimation({
        container,
        renderer: "svg",
        loop: !reduceMotion,
        autoplay: !reduceMotion,
        animationData,
      });
      destroy = () => animation.destroy();
    });

    return () => {
      cancelled = true;
      destroy?.();
    };
  }, [animationData]);

  return <div ref={containerRef} aria-hidden="true" className={className} data-testid="recap-lottie" />;
}
