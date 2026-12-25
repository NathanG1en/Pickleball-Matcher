"use client";

import { useState } from "react";
import { MiniCourt } from "./mini-court";

const SPOTS = [[13, 8], [13, 20], [43, 8], [43, 20]] as const;
const MAX_COURTS = 3;

export function courtFillText(count: number): string {
  const open = (4 - (count % 4)) % 4;
  const full = Math.floor(count / 4);
  if (open === 0) return full === 1 ? "Full court" : `${full} full courts`;
  if (full === 0) return `${open} more for doubles`;
  return `${open} more for ${full + 1} courts`;
}

/** Players as balls on small courts, four to a court. Balls added after the first render drop in. */
export function CourtFill({ count, className = "" }: { readonly count: number; readonly className?: string }) {
  const [seen, setSeen] = useState({ count, settled: count });
  if (seen.count !== count) setSeen({ count, settled: Math.min(seen.count, count) });
  if (count < 1) return null;

  const total = Math.ceil(count / 4);
  const firstCourt = Math.max(0, total - MAX_COURTS);

  return (
    <div data-testid="court-fill" className={`flex flex-wrap items-center gap-x-2 gap-y-1 text-ink ${className}`}>
      <span className="inline-flex gap-1" aria-hidden="true">
        {Array.from({ length: total - firstCourt }, (_, i) => firstCourt + i).map(court => (
          <MiniCourt
            key={court}
            spots={SPOTS.map(([x, y], spot) => {
              const index = court * 4 + spot;
              return { x, y, state: index >= count ? "open" : index >= seen.settled ? "new" : "taken" };
            })}
          />
        ))}
      </span>
      <span className="text-xs font-bold text-neutral-700">{courtFillText(count)}</span>
    </div>
  );
}
