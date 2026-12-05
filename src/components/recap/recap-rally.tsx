"use client";

import { useState, type KeyboardEvent, type MouseEvent } from "react";

/**
 * A tiny side-on court where two pickleballs rally between two paddles, like a
 * two-ball drill: one deep, high ball and one low dink. Each ball bounces once on
 * the far side before the other paddle returns it. It plays two rallies, then
 * each player holds a ball at their paddle and "Tap to replay" fades in. Tapping
 * remounts the drawing, which restarts the CSS animations. Motion lives in
 * globals.css (`.recap-rally-*`). Transforms on SVG elements use viewBox units, so
 * the rally scales with the page.
 */
export function RecapRally() {
  const [playCount, setPlayCount] = useState(0);

  // The book turns pages on click and toggles pause on Space, so keep a replay
  // tap or keypress from reaching it.
  const replay = (event: MouseEvent<HTMLButtonElement>) => {
    event.stopPropagation();
    setPlayCount((count) => count + 1);
  };
  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (event.key === " " || event.key === "Enter") event.stopPropagation();
  };

  // Grows to fill spare space on the page (up to 96px) and shrinks first when space is tight.
  return (
    <button
      type="button"
      onClick={replay}
      onKeyDown={onKeyDown}
      aria-label="Replay rally"
      className="block min-h-0 max-h-24 w-full flex-1 basis-24 cursor-pointer rounded-lg outline-none focus-visible:ring-4 focus-visible:ring-black/20"
    >
      <svg
        key={playCount}
        aria-hidden="true"
        data-testid="recap-rally"
        viewBox="0 0 300 84"
        preserveAspectRatio="xMidYMid meet"
        className="recap-rally h-full w-full overflow-visible"
      >
        {/* Court surface and net */}
        <line x1="4" y1="80" x2="296" y2="80" stroke="#000" strokeWidth="3" strokeLinecap="round" />
        <line x1="150" y1="56" x2="150" y2="80" stroke="#000" strokeWidth="3" strokeLinecap="round" />
        <line x1="150" y1="58" x2="150" y2="78" stroke="#000" strokeWidth="9" strokeOpacity="0.12" />

        <Paddle className="recap-rally-paddle-left" x={6} />
        <Paddle className="recap-rally-paddle-right" x={278} mirrored />

        <g className="recap-rally-ball-x recap-rally-ball-1">
          <g className="recap-rally-ball-y">
            <Ball fill="#ccff00" />
          </g>
        </g>
        <g className="recap-rally-ball-x recap-rally-ball-2">
          <g className="recap-rally-ball-y">
            <Ball fill="#fde047" />
          </g>
        </g>

        <text
          className="recap-rally-hint"
          x="150"
          y="16"
          textAnchor="middle"
          fontFamily="var(--font-mono, ui-monospace, monospace)"
          fontSize="10"
          fontWeight="800"
          letterSpacing="1"
          fill="#525252"
        >
          TAP TO REPLAY
        </text>
      </svg>
    </button>
  );
}

function Paddle({ className, x, mirrored = false }: { className: string; x: number; mirrored?: boolean }) {
  return (
    <g className={className}>
      <g transform={mirrored ? `translate(${x + 16} 0) scale(-1 1)` : `translate(${x} 0)`}>
        <rect x="0" y="34" width="16" height="22" rx="7" fill="#fff" stroke="#000" strokeWidth="2.5" />
        <rect x="5.5" y="55" width="5" height="11" rx="2" fill="#000" />
      </g>
    </g>
  );
}

/** A ball centred on the origin; the parent groups move it. */
function Ball({ fill }: { fill: string }) {
  return (
    <g>
      <circle cx="0" cy="0" r="6" fill={fill} stroke="#000" strokeWidth="2" />
      <circle cx="-2" cy="-1.8" r="1" fill="#000" />
      <circle cx="2.2" cy="-1" r="1" fill="#000" />
      <circle cx="0" cy="2.4" r="1" fill="#000" />
    </g>
  );
}
