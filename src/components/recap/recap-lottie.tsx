"use client";

import { useEffect, useRef } from "react";

let lottieModulePromise: Promise<typeof import("lottie-web/build/player/lottie_svg")> | null = null;

/** Preloads the SVG-only `lottie-web` player on the client so delayed one-shot animations start on the exact frame (#333). */
export function preloadRecapLottie(): Promise<typeof import("lottie-web/build/player/lottie_svg")> {
  if (!lottieModulePromise) {
    lottieModulePromise = import("lottie-web/build/player/lottie_svg");
  }
  return lottieModulePromise;
}

export interface RecapLottieProps {
  readonly animationData: object;
  readonly className?: string;
  readonly loop?: boolean;
  readonly reducedMotionFrame?: number;
  readonly onEnterFrame?: (currentFrame: number) => void;
  readonly onComplete?: () => void;
}

/**
 * Plays a Lottie animation. lottie-web touches `document` when it loads, so it
 * is imported in an effect, on the client only. Under reduced motion the first
 * frame (or `reducedMotionFrame`) is shown and nothing plays.
 */
export function RecapLottie({
  animationData,
  className,
  loop = true,
  reducedMotionFrame,
  onEnterFrame,
  onComplete,
}: RecapLottieProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const onEnterFrameRef = useRef(onEnterFrame);
  const onCompleteRef = useRef(onComplete);

  useEffect(() => {
    onEnterFrameRef.current = onEnterFrame;
    onCompleteRef.current = onComplete;
  }, [onEnterFrame, onComplete]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    let cancelled = false;
    let destroy: (() => void) | undefined;

    void preloadRecapLottie().then(({ default: lottie }) => {
      if (cancelled) return;
      container.replaceChildren();
      const reduceMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
      const animation = lottie.loadAnimation({
        container,
        renderer: "svg",
        loop: reduceMotion ? false : loop,
        autoplay: !reduceMotion,
        animationData,
      });

      if (reduceMotion) {
        if (reducedMotionFrame !== undefined) {
          animation.goToAndStop(reducedMotionFrame, true);
        }
        onCompleteRef.current?.();
      } else {
        animation.addEventListener("enterFrame", (event: { currentTime?: number }) => {
          if (typeof event?.currentTime === "number") {
            onEnterFrameRef.current?.(event.currentTime);
          }
        });
        animation.addEventListener("complete", () => {
          onCompleteRef.current?.();
        });
      }

      destroy = () => {
        animation.destroy();
        container.replaceChildren();
      };
    });

    return () => {
      cancelled = true;
      destroy?.();
    };
  }, [animationData, loop, reducedMotionFrame]);

  return <div ref={containerRef} aria-hidden="true" className={className} data-testid="recap-lottie" />;
}
