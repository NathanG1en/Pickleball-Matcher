import React, { type HTMLAttributes, type ReactNode } from "react";

/**
 * A top-down court lying on its side: the net across the middle, then a kitchen and two stacked
 * service boxes on each side, in real proportions (1341 × 610 cm). Long names make it taller
 * rather than being cut off. Takes one `CourtSide` for the left and one for the right.
 */
export function PickleballCourt({ children }: { children: ReactNode }) {
  return (
    <div className="@container py-1.5">
      <div className="relative grid aspect-[1341/610] grid-cols-2 border-[3px] border-black bg-court">
        {children}
        {/* The net, with its posts standing just outside the sidelines. */}
        <span aria-hidden="true" className="pointer-events-none absolute -inset-y-2.5 left-1/2 w-1.5 -translate-x-1/2 rounded-full bg-black" />
      </div>
    </div>
  );
}

export interface CourtSideProps extends HTMLAttributes<HTMLDivElement> {
  readonly side: "left" | "right";
  /** One item per service box, top then bottom. A lone item stands across both boxes. */
  readonly boxes: readonly ReactNode[];
  /** Sits by the net, in the kitchen. */
  readonly kitchen?: ReactNode;
  readonly servesFirst?: boolean;
  readonly serverTestId?: string;
}

/** One team's half of the court. */
export function CourtSide({ side, boxes, kitchen, servesFirst = false, serverTestId, className = "", ...rest }: CourtSideProps) {
  const isLeft = side === "left";
  const isAlone = boxes.length === 1;
  const serveTag = servesFirst && (
    <span
      data-testid={serverTestId}
      className="whitespace-nowrap rounded-full border-[1.5px] border-black bg-white px-2 py-0.5 text-[11px] font-bold leading-none text-black @xl:px-2.5 @xl:py-1 @xl:text-xs"
    >
      Serves first
    </span>
  );

  return (
    <div
      role="group"
      className={`grid min-w-0 ${
        isLeft ? "grid-cols-[minmax(0,457fr)_minmax(2.75rem,213fr)]" : "grid-cols-[minmax(2.75rem,213fr)_minmax(0,457fr)]"
      } ${className}`}
      {...rest}
    >
      <div className={`relative row-start-1 grid min-w-0 ${isAlone ? "" : "grid-rows-2"} ${isLeft ? "col-start-1" : "col-start-2"}`}>
        <span aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-1/2 h-[3px] -translate-y-1/2 bg-black" />
        {boxes.map((box, index) => (
          <div
            key={index}
            className={`relative flex min-w-0 flex-col items-center justify-center gap-1 px-1.5 text-center ${
              isAlone ? "py-2" : servesFirst ? (index === 0 ? "pb-3.5 pt-1.5" : "pb-1.5 pt-3.5") : "py-1.5"
            }`}
          >
            {/* A lone player's name breaks the centre line instead of being struck through by it. */}
            {isAlone ? <div className="flex max-w-full flex-col items-center gap-1 bg-court px-1 py-1">{box}{serveTag}</div> : box}
          </div>
        ))}
        {!isAlone && serveTag && (
          <span className="pointer-events-none absolute left-1/2 top-1/2 flex -translate-x-1/2 -translate-y-1/2">{serveTag}</span>
        )}
      </div>
      <div
        className={`row-start-1 flex min-w-0 items-center justify-center bg-court-kitchen ${
          isLeft ? "col-start-2 border-l-[3px] border-black pr-[3px]" : "col-start-1 border-r-[3px] border-black pl-[3px]"
        }`}
      >
        {kitchen}
      </div>
    </div>
  );
}

/** A player's name painted on the court. */
export function CourtPlayerName({ name, isViewer = false }: { name: string; isViewer?: boolean }) {
  return (
    <>
      <span className="max-w-full break-words text-sm font-extrabold leading-tight text-white @xl:text-xl">{name}</span>
      {isViewer && (
        <span className="rounded bg-black px-1.5 py-0.5 text-[10px] font-black uppercase leading-none text-accent @xl:text-xs">YOU</span>
      )}
    </>
  );
}
