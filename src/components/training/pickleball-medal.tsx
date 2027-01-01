import React from "react";

/** Podium colours: warm gold for 1st/PB, medium silver for 2nd, rich bronze for 3rd. */
const RANK_FILL: Record<1 | 2 | 3, string> = {
  // ui-audit-ignore-next-line: metallic gold medal fill
  1: "#f5b727",
  // ui-audit-ignore-next-line: metallic silver medal fill
  2: "#8e9299",
  // ui-audit-ignore-next-line: metallic bronze medal fill
  3: "#d97706",
};

export interface PickleballMedalProps {
  readonly rank: 1 | 2 | 3;
  /** Rendered width/height in px. */
  readonly size?: number;
  readonly className?: string;
  /** Hide from screen readers when nearby text already names it (e.g. "Personal Best:"). */
  readonly decorative?: boolean;
}

/** A podium medal with a ribbon silhouette: "PB" on the best result, "2" and "3" on the runners-up. */
export function PickleballMedal({ rank, size = 48, className, decorative = false }: PickleballMedalProps) {
  const label = rank === 1 ? "PB" : String(rank);
  return (
    <svg
      viewBox="0 0 24 26"
      width={size}
      height={size}
      className={className}
      {...(decorative
        ? { "aria-hidden": true, focusable: "false" as const }
        : { role: "img", "aria-label": rank === 1 ? "Personal best" : `${rank === 2 ? "2nd" : "3rd"} best` })}
    >
      {/* Tiny V-ribbon silhouette */}
      <path
        d="M6.5 1.5h4l1.5 6.5H8.5Z"
        fill={RANK_FILL[rank]}
        stroke="var(--color-ink)"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      <path
        d="M17.5 1.5h-4L12 8h3.5Z"
        fill={RANK_FILL[rank]}
        stroke="var(--color-ink)"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      {/* Medal disc */}
      <circle
        cx="12"
        cy="16"
        r="8.8"
        fill={RANK_FILL[rank]}
        stroke="var(--color-ink)"
        strokeWidth="1.75"
      />
      <text
        x="12"
        y="16"
        textAnchor="middle"
        dominantBaseline="central"
        fontSize={rank === 1 ? 9.2 : 10.8}
        fontWeight="900"
        className="font-display"
        fill="var(--color-ink)"
      >
        {label}
      </text>
    </svg>
  );
}

/** Sun rays fanning out on both sides of the top medal, like a podium flash. */
export function MedalRays({ className }: { readonly className?: string }) {
  // Angles in degrees from horizontal, with alternating long and short rays.
  const rays = [-34, -20, 0, 20, 34].map((angle, i) => ({ angle, long: i % 2 === 0 }));
  const side = (dir: 1 | -1) =>
    rays.map(({ angle, long }) => {
      const rad = (angle * Math.PI) / 180;
      const inner = 62;
      const outer = long ? 92 : 80;
      const x1 = 120 + dir * inner * Math.cos(rad);
      const y1 = 60 + inner * Math.sin(rad);
      const x2 = 120 + dir * outer * Math.cos(rad);
      const y2 = 60 + outer * Math.sin(rad);
      return <line key={`${dir}-${angle}`} x1={x1} y1={y1} x2={x2} y2={y2} />;
    });
  return (
    <svg viewBox="0 0 240 120" className={className} aria-hidden="true">
      <g stroke="var(--color-host-badge)" strokeWidth="5" strokeLinecap="round">
        {side(1)}
        {side(-1)}
      </g>
    </svg>
  );
}
