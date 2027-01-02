"use client";

import { useState, type ReactNode } from "react";

/** A courtside flip scoreboard card. It flips only when the score changes while you are watching. */
export function FlipScore({ value, empty }: { readonly value: string; readonly empty?: ReactNode }) {
  const [card, setCard] = useState({ value, previous: value, flips: 0 });
  if (card.value !== value) setCard({ value, previous: card.value, flips: card.flips + 1 });

  if (value === "" && empty) return empty;

  return (
    <span className="flip-score relative inline-flex min-h-9 min-w-12 items-center justify-center rounded-lg border-[1.5px] border-black bg-white px-2 py-1 font-display text-base font-black text-black">
      {value}
      {card.flips > 0 && (
        <span key={card.flips} aria-hidden="true" data-testid="flip-score-flap" className="flip-score-flaps">
          <span className="flip-score-face flip-score-old-bottom" data-face={card.previous || "–"} />
          <span className="flip-score-face flip-score-old-top" data-face={card.previous || "–"} />
          <span className="flip-score-face flip-score-new-bottom" data-face={value} />
        </span>
      )}
    </span>
  );
}
