"use client";

import { useState } from "react";
import { PickleballIcon } from "@/components/ui/icons";

/** One ball per court, filled in as each score arrives. They hop together when the round is done. */
export function RoundBalls({ done }: { readonly done: readonly boolean[] }) {
  const key = done.map(Number).join("");
  const [seen, setSeen] = useState({ key, previous: key });
  if (seen.key !== key) setSeen({ key, previous: seen.key });
  const justFinished = seen.previous !== key && done.every(Boolean);

  return (
    <span aria-hidden="true" data-testid="round-balls" className="inline-flex gap-1">
      {done.map((isDone, index) => {
        if (!isDone) return <span key={index} className="h-3.5 w-3.5 rounded-full border-[1.5px] border-dashed border-neutral-500" />;
        const motion = justFinished ? "moment-round-ball-all" : seen.previous[index] === "0" ? "moment-round-ball-in" : "";
        return (
          <span key={`${index}-${motion}`} className={`h-3.5 w-3.5 ${motion}`} style={justFinished ? { animationDelay: `${index * 70}ms` } : undefined}>
            <PickleballIcon className="block h-3.5 w-3.5 text-ink" />
          </span>
        );
      })}
    </span>
  );
}
