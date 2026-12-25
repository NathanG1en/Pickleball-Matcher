"use client";

import { useState } from "react";
import { MiniCourt } from "./mini-court";

const SIZES: Record<number, readonly (readonly [number, number])[]> = {
  4: [[13, 8], [13, 20], [43, 8], [43, 20]],
  3: [[13, 8], [13, 20], [43, 14]],
  2: [[13, 14], [43, 14]],
};

/** Shows 2v2, 2v1 or 1v1 as players on a court. Players who change places drop into their new spots. */
export function CourtSize({ size, isNew = false }: { readonly size: number; readonly isNew?: boolean }) {
  const [seen, setSeen] = useState({ size, previous: isNew ? 0 : size });
  if (seen.size !== size) setSeen({ size, previous: seen.size });
  const before = new Set((SIZES[seen.previous] ?? []).map(String));

  return (
    <MiniCourt
      spots={(SIZES[size] ?? []).map(([x, y]) => ({ x, y, state: before.has(String([x, y])) ? "taken" : "new" }))}
    />
  );
}
