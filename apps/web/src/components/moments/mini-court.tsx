import { PickleballIcon } from "@/components/ui/icons";

export interface CourtSpot {
  readonly x: number;
  readonly y: number;
  /** A `new` ball drops in; an `open` spot is a dashed ring. */
  readonly state: "taken" | "new" | "open";
}

/** A small court seen from above, with players as balls. Decorative: pair it with text. */
export function MiniCourt({ spots }: { readonly spots: readonly CourtSpot[] }) {
  return (
    <svg width="56" height="28" viewBox="0 0 56 28" aria-hidden="true" focusable="false" className="block shrink-0 overflow-visible text-ink">
      <rect x="1" y="1" width="54" height="26" rx="2" fill="white" stroke="currentColor" strokeWidth="1.5" />
      <path d="M28 1v26" stroke="currentColor" strokeWidth="1.5" />
      {spots.map(({ x, y, state }) =>
        state === "open" ? (
          <circle key={`${x}-${y}`} cx={x} cy={y} r="3.5" fill="none" stroke="currentColor" strokeWidth="1" strokeDasharray="2 2" opacity="0.6" />
        ) : (
          <g key={`${x}-${y}`} className={state === "new" ? "moment-court-fill-ball" : undefined}>
            <PickleballIcon x={x - 5} y={y - 5} width="10" height="10" className="" />
          </g>
        ),
      )}
    </svg>
  );
}
