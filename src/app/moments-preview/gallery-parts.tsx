"use client";

import { useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";

export function Moment({ id, title, where, onReplay, children }: { id: string; title: string; where: string; onReplay?: () => void; children: ReactNode }) {
  return (
    <section id={id} data-testid={`gallery-${id}`} className="space-y-3 border-t-2 border-black pt-4">
      <div className="flex items-end justify-between gap-3">
        <div className="min-w-0">
          <h2 className="font-display text-2xl font-black uppercase leading-none text-black">{title}</h2>
          <p className="mt-1 text-sm font-semibold text-neutral-600">{where}</p>
        </div>
        {onReplay && <Button size="sm" variant="secondary" onClick={onReplay}>Replay</Button>}
      </div>
      {children}
    </section>
  );
}

/** Remounts its children, so once-only moments can be watched again. */
export function useReplay(...onceKeys: string[]) {
  const [run, setRun] = useState(0);
  return [run, () => {
    onceKeys.forEach(key => window.sessionStorage.removeItem(`pickleball:moment:${key}`));
    setRun(n => n + 1);
  }] as const;
}
