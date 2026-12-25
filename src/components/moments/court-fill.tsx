"use client";

import { useState } from "react";
import { PickleballIcon } from "@/components/ui/icons";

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
          <svg key={court} width="56" height="28" viewBox="0 0 56 28" className="block overflow-visible" focusable="false">
            <rect x="1" y="1" width="54" height="26" rx="2" fill="white" stroke="currentColor" strokeWidth="1.5" />
            <path d="M28 1v26" stroke="currentColor" strokeWidth="1.5" />
            {SPOTS.map(([cx, cy], spot) => {
              const index = court * 4 + spot;
              return index < count ? (
                <g key={spot} className={index >= seen.settled ? "moment-court-fill-ball" : undefined}>
                  <PickleballIcon x={cx - 5} y={cy - 5} width="10" height="10" className="" />
                </g>
              ) : (
                <circle key={spot} cx={cx} cy={cy} r="3.5" fill="none" stroke="currentColor" strokeWidth="1" strokeDasharray="2 2" opacity="0.6" />
              );
            })}
          </svg>
        ))}
      </span>
      <span className="text-xs font-bold text-neutral-700">{courtFillText(count)}</span>
    </div>
  );
}
