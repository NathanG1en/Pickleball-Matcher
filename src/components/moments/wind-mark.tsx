import type { CSSProperties } from "react";
import { PickleballIcon } from "@/components/ui/icons";

/** Mirrors the 15 mph point where the forecast already counts as poor for playing. */
export function windLevel(mph: number): 0 | 1 | 2 {
  return mph >= 15 ? 2 : mph >= 8 ? 1 : 0;
}

/** A ball pushed further across, with more streaks behind it, the windier it is. It blows in once. */
export function WindMark({ mph }: { readonly mph: number }) {
  const level = windLevel(mph);
  const x = level * 7;
  return (
    <svg width={12 + x} height="12" viewBox={`0 0 ${12 + x} 12`} aria-hidden="true" focusable="false" data-wind={level} className="block shrink-0 overflow-visible">
      {level > 0 && (
        <path d={level === 2 ? "M1 3.5h10M3 8.5h8" : "M1 6h4"} stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
      )}
      <g className={level > 0 ? "moment-wind-ball" : undefined} style={{ "--wind-from": `${-x}px` } as CSSProperties}>
        <PickleballIcon x={x + 1} y="1" width="10" height="10" className="" />
      </g>
    </svg>
  );
}
