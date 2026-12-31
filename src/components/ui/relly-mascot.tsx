"use client";

import React, { useEffect, useRef, useState } from "react";
import { loadDotLottie } from "@/lib/mascot/dotlottie-loader";
import {
  getRellyLottiePath,
  getRellyHoverRestFrame,
  getRellyPlaybackMode,
  getRellySvgPath,
  withoutRellyExclamation,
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
  /** Hide the exclamation accent in the peek animation. */
  hideExclamation?: boolean;
  /** Override the default Duolingo-style playback mode for this pose. */
  playbackMode?: RellyPlaybackMode;
  /** Incrementing this counter replays the animation from frame 0. */
  replaySignal?: number;
  /** Optional `[startFrame, endFrame]` segment to loop seamlessly after the initial/clicked playback finishes. */
  idleLoopSegment?: readonly [number, number];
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
  hideExclamation = false,
  playbackMode,
  replaySignal = 0,
  idleLoopSegment,
  className = "",
  onPointerEnter,
  onClick,
  ...props
}: RellyMascotProps) {
  const px = SIZE_PX[size];
  const decorative = alt === "";
  const mode = playbackMode ?? getRellyPlaybackMode(pose);
  const idleStart = idleLoopSegment?.[0] ?? null;
  const idleEnd = idleLoopSegment?.[1] ?? null;
  const lottieContainerRef = useRef<HTMLDivElement>(null);
  const animRef = useRef<{
    loop: boolean | number;
    totalFrames: number;
    goToAndPlay: (value: number, isFrame?: boolean) => void;
    playSegments: (segments: [number, number], forceFlag?: boolean) => void;
  } | null>(null);
  const fullEndFrameRef = useRef<number>(0);
  const [readyKey, setReadyKey] = useState<string | null>(null);
  const animKey = `${pose}:${mode}:${idleStart ?? ""}:${idleEnd ?? ""}:${hideExclamation}`;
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
        const hasIdleLoop = idleStart !== null && idleEnd !== null;
        const animation = lottie.loadAnimation({
          container,
          renderer: "svg",
          loop: hasIdleLoop ? false : mode === "loop",
          autoplay: mode !== "hover",
          animationData: hideExclamation ? withoutRellyExclamation(animationData) : animationData,
        });
        // Allow animated limbs/bounces to extend naturally beyond the nominal canvas box without clipping.
        const svg = container.querySelector("svg");
        if (svg) {
          svg.style.overflow = "visible";
          svg.querySelector("g[clip-path]")?.removeAttribute("clip-path");
        }
        if (mode === "hover") {
          animation.goToAndStop(getRellyHoverRestFrame(pose), true);
        }
        fullEndFrameRef.current = Math.round(animation.totalFrames) || (idleEnd ?? 0);
        if (hasIdleLoop) {
          animation.addEventListener("complete", () => {
            animation.loop = true;
            animation.playSegments([idleStart, idleEnd], true);
          });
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
  }, [pose, animated, mode, animKey, idleStart, idleEnd, hideExclamation]);

  const replayAnimation = () => {
    const anim = animRef.current;
    if (!anim) return;
    if (idleStart !== null && idleEnd !== null) {
      anim.loop = false;
      anim.playSegments([0, fullEndFrameRef.current || idleEnd], true);
    } else {
      anim.goToAndPlay(0, true);
    }
  };

  useEffect(() => {
    if (replaySignal > 0) {
      replayAnimation();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [replaySignal]);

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
      className={`${positionClass} inline-block shrink-0 select-none overflow-visible ${pointerClass} ${SIZE_CLASS[size]} ${className}`.trim()}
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
        className={`absolute inset-0 h-full w-full overflow-visible ${lottieReady ? "opacity-100" : "opacity-0"}`}
      />
    </span>
  );
}
