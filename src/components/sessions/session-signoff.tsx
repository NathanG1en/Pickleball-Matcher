"use client";

import React, { useEffect, useRef, useSyncExternalStore } from "react";
import { PickleballIcon } from "@/components/ui/icons";
import { consumeSessionEnded } from "@/lib/animations/session-signoff";

const emptySubscribe = () => () => {};
const useHydrated = () => useSyncExternalStore(emptySubscribe, () => true, () => false);

export function SessionSignOffSvg({
  svgRef,
  className = "w-[72px] h-[40px]",
  dataTestId,
}: {
  readonly svgRef?: React.RefObject<SVGSVGElement | null>;
  readonly className?: string;
  readonly dataTestId?: string;
}) {
  return (
    <svg
      ref={svgRef}
      width="72"
      height="40"
      viewBox="0 0 72 40"
      className={`session-signoff pointer-events-none block shrink-0 text-black ${className}`}
      data-testid={dataTestId}
      data-motion="still"
      aria-hidden="true"
      focusable="false"
      onAnimationEnd={(event) => {
        if (event.animationName === "session-signoff-roll") {
          event.currentTarget.dataset.motion = "still";
        }
      }}
    >
      <g transform="translate(4 2) rotate(-18 17 18)">
        <rect x="8" y="3" width="22" height="24" rx="8" fill="var(--neo-sky)" stroke="currentColor" strokeWidth="2" />
        <path d="M16 27v9h6v-9" fill="var(--neo-yellow)" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
        <path d="M13 11h12" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      </g>
      <g className="session-signoff-ball">
        <PickleballIcon x="40" y="20" width="16" height="16" className="" />
      </g>
    </svg>
  );
}

export function AnimatedSessionSignOffIcon({
  groupId,
  sessionId,
  onReplay,
  className = "w-full h-full",
  svgClassName = "w-11 h-7 sm:w-12 sm:h-8",
  ariaLabel = "Replay session sign-off",
  dataTestId = "session-signoff",
}: {
  readonly groupId?: string;
  readonly sessionId?: string | null;
  readonly onReplay?: () => void;
  readonly className?: string;
  readonly svgClassName?: string;
  readonly ariaLabel?: string;
  readonly dataTestId?: string;
}) {
  const artRef = useRef<SVGSVGElement>(null);
  const played = useRef(false);
  const isHydrated = useHydrated();

  useEffect(() => {
    const art = artRef.current;
    if (!art || played.current) return;
    const justEnded = Boolean(groupId && sessionId && consumeSessionEnded(groupId, sessionId));
    if (!justEnded) return;
    played.current = true;
    if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      art.dataset.motion = "roll";
    }
  }, [groupId, sessionId]);

  const replay = () => {
    const art = artRef.current;
    if (art && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      if (art.dataset.motion !== "roll") {
        art.dataset.motion = "roll";
      }
    }
    onReplay?.();
  };

  return (
    <button
      type="button"
      data-hydrated={isHydrated ? "true" : undefined}
      aria-label={ariaLabel}
      title={ariaLabel}
      onClick={replay}
      className={`inline-flex shrink-0 cursor-pointer items-center justify-center rounded-2xl border-0 bg-transparent p-0 text-black hover:scale-105 active:scale-95 transition-transform duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-black ${className}`}
    >
      <SessionSignOffSvg
        svgRef={artRef}
        className={svgClassName}
        dataTestId={dataTestId}
      />
    </button>
  );
}

export function SessionSignOff({
  groupId,
  sessionId,
  play = false,
}: {
  readonly groupId?: string;
  readonly sessionId?: string;
  readonly play?: boolean;
}) {
  const artRef = useRef<SVGSVGElement>(null);
  const played = useRef(false);
  const isHydrated = useHydrated();

  useEffect(() => {
    const art = artRef.current;
    if (!art || played.current) return;
    const justEnded = play || Boolean(groupId && sessionId && consumeSessionEnded(groupId, sessionId));
    if (!justEnded) return;
    played.current = true;
    if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) art.dataset.motion = "roll";
  }, [groupId, sessionId, play]);

  const replay = () => {
    const art = artRef.current;
    if (!art || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    // Let the current animation finish before accepting another replay.
    if (art.dataset.motion !== "roll") art.dataset.motion = "roll";
  };

  return (
    <button
      type="button"
      data-hydrated={isHydrated ? "true" : undefined}
      aria-label="Replay session sign-off"
      title="Replay session sign-off"
      className="inline-flex h-11 w-[72px] shrink-0 cursor-pointer items-center justify-center rounded-lg border-0 bg-transparent p-0 text-black"
      onClick={replay}
    >
      <SessionSignOffSvg svgRef={artRef} dataTestId="session-signoff" />
    </button>
  );
}
