"use client";

import React, { useEffect, useRef, useState } from "react";
import { loadDotLottie } from "@/lib/mascot/dotlottie-loader";
import {
  getRellyLottiePath,
  getRellyPlaybackMode,
  getRellySvgPath,
  type RellyPlaybackMode,
  type RellyPose,
} from "@/lib/mascot/relly-motion";

export type { RellyPlaybackMode, RellyPose };

export type RellySize = "xs" | "sm" | "md" | "lg" | "xl";

const SIZE_PX: Record<RellySize, number> = {
  xs: 48,
  sm: 80,
  md: 112,
  lg: 144,
  xl: 176,
};

const SIZE_CLASS: Record<RellySize, string> = {
  xs: "w-12 h-12",
  sm: "w-20 h-20",
  md: "w-28 h-28",
  lg: "w-36 h-36",
  xl: "w-44 h-44",
};

let lottiePlayerPromise: Promise<typeof import("lottie-web/build/player/lottie_svg")> | null = null;

function getLottiePlayer() {
  if (!lottiePlayerPromise) {
    lottiePlayerPromise = import("lottie-web/build/player/lottie_svg");
  }
  return lottiePlayerPromise;
}

export interface RellyMascotProps
  extends Omit<React.ComponentPropsWithRef<"span">, "children"> {
  pose: RellyPose;
  size?: RellySize;
  /** Keep empty string for decorative appearances so screen readers skip it. */
  alt?: string;
  /** Disable Lottie animation and render the static SVG only. */
  animated?: boolean;
  /** Override the default Duolingo-style playback mode for this pose. */
  playbackMode?: RellyPlaybackMode;
  /** Incrementing this counter replays the animation from frame 0. */
  replaySignal?: number;
}

/**
 * Relly the relish-jar mascot.
 * Renders the crisp static SVG immediately on SSR and under `prefers-reduced-motion: reduce`,
 * then upgrades on the client to the matching `.lottie` animation in `public/mascot-lottie/`.
 */
export function RellyMascot({
  pose,
  size = "md",
  alt = "",
  animated = true,
  playbackMode,
  replaySignal = 0,
  className = "",
  onPointerEnter,
  onClick,
  ...props
}: RellyMascotProps) {
  const px = SIZE_PX[size];
  const decorative = alt === "";
  const mode = playbackMode ?? getRellyPlaybackMode(pose);
  const lottieContainerRef = useRef<HTMLDivElement>(null);
  const animRef = useRef<{ goToAndPlay: (value: number, isFrame?: boolean) => void } | null>(null);
  const [readyKey, setReadyKey] = useState<string | null>(null);
  const animKey = `${pose}:${mode}`;
  const lottieReady = animated && readyKey === animKey;

  useEffect(() => {
    animRef.current = null;
    if (!animated) return;
    if (typeof window === "undefined") return;
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;

    const container = lottieContainerRef.current;
    if (!container) return;

    let cancelled = false;
    let destroy: (() => void) | undefined;

    void Promise.all([getLottiePlayer(), loadDotLottie(getRellyLottiePath(pose))])
      .then(([{ default: lottie }, animationData]) => {
        if (cancelled) return;
        container.replaceChildren();
        const animation = lottie.loadAnimation({
          container,
          renderer: "svg",
          loop: mode === "loop",
          autoplay: mode !== "hover",
          animationData,
        });
        if (mode === "hover") {
          animation.goToAndStop(0, true);
        }
        animRef.current = animation;
        setReadyKey(animKey);
        destroy = () => {
          animRef.current = null;
          animation.destroy();
          container.replaceChildren();
        };
      })
      .catch(() => {
        // Keep static SVG fallback visible on any network/decode failure
      });

    return () => {
      cancelled = true;
      destroy?.();
    };
  }, [pose, animated, mode, animKey]);

  useEffect(() => {
    if (replaySignal > 0 && animRef.current) {
      animRef.current.goToAndPlay(0, true);
    }
  }, [replaySignal]);

  const replayAnimation = () => {
    if (animRef.current) {
      animRef.current.goToAndPlay(0, true);
    }
  };

  const triggerHoverPlay = () => {
    if (mode === "hover") {
      replayAnimation();
    }
  };

  const pointerClass = /\bpointer-events-(none|auto)\b/.test(className)
    ? ""
    : animated
      ? "pointer-events-auto cursor-pointer"
      : "pointer-events-none";
  const positionClass = /\b(absolute|fixed|sticky|static)\b/.test(className) ? "" : "relative";

  return (
    <span
      role={decorative ? undefined : "img"}
      aria-label={decorative ? undefined : alt}
      aria-hidden={decorative ? true : undefined}
      data-relly-pose={pose}
      data-relly-animated={lottieReady ? "true" : "false"}
      className={`${positionClass} inline-block shrink-0 select-none ${pointerClass} ${SIZE_CLASS[size]} ${className}`.trim()}
      onPointerEnter={(event) => {
        triggerHoverPlay();
        onPointerEnter?.(event);
      }}
      onClick={(event) => {
        if (animated) {
          replayAnimation();
        }
        onClick?.(event);
      }}
      {...props}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={getRellySvgPath(pose)}
        alt={alt}
        aria-hidden={decorative ? true : undefined}
        width={px}
        height={px}
        decoding="async"
        draggable={false}
        className={`h-full w-full object-contain ${lottieReady ? "opacity-0" : "opacity-100"}`}
      />
      <div
        ref={lottieContainerRef}
        aria-hidden="true"
        className={`absolute inset-0 h-full w-full ${lottieReady ? "opacity-100" : "opacity-0"}`}
      />
    </span>
  );
}
