"use client";

import { useEffect, useRef, useState } from "react";
import { RellyMascot } from "@/components/ui/relly-mascot";

export function isPickleScore(team1Score: number | null, team2Score: number | null): boolean {
  return (team1Score === 11 && team2Score === 0) || (team1Score === 0 && team2Score === 11);
}

/** Mount only after a successful score save; historical scores never trigger it. */
export function PickleCelebration() {
  const artRef = useRef<HTMLSpanElement>(null);
  const [dismissed, setDismissed] = useState(false);
  const [replayCount, setReplayCount] = useState(0);

  useEffect(() => {
    const art = artRef.current;
    if (!art || art.dataset.motion === "wiggle") return;
    if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) art.dataset.motion = "wiggle";
  }, []);

  const replay = () => {
    const art = artRef.current;
    if (!art || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    if (art.dataset.motion !== "wiggle") art.dataset.motion = "wiggle";
    setReplayCount((c) => c + 1);
  };

  if (dismissed) return null;

  return (
    <div data-testid="pickle-celebration" className="flex items-center gap-3 rounded-xl border-2 border-black bg-lime-50 px-3 py-2 text-black">
      <button type="button" aria-label="Replay pickle celebration" title="Replay pickle celebration" onClick={replay}
        className="inline-flex h-20 w-20 shrink-0 cursor-pointer items-center justify-center rounded-lg border-0 bg-transparent p-0">
        <RellyMascot
          ref={artRef}
          pose="hyped"
          size="sm"
          replaySignal={replayCount}
          data-testid="pickle-mascot"
          data-motion="still"
          className="pickle-mascot"
          onAnimationEnd={(event) => {
            if (event.animationName === "pickle-victory-wiggle") event.currentTarget.dataset.motion = "still";
          }}
        />
      </button>
      <p role="status" className="font-display text-2xl font-black uppercase leading-tight">Pickled! <span className="whitespace-nowrap">11–0</span></p>
      <button type="button" aria-label="Dismiss pickle celebration" onClick={() => setDismissed(true)}
        className="ml-auto inline-flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-lg border-0 bg-transparent p-0 text-2xl">
        <span aria-hidden="true">×</span>
      </button>
    </div>
  );
}
