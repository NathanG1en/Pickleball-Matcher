"use client";

import { AlertTriangleIcon, TargetIcon, ZapIcon } from "@/components/ui/icons";

/** Shown while the lineup is unlocked: how to edit it, and how many players were moved. */
export function ManualEditBanner({
  hasModifications,
  modificationCount,
  onReset,
}: {
  hasModifications: boolean;
  modificationCount: number;
  onReset: () => void;
}) {
  return (
    <div className="p-4 bg-amber-100 border-[3px] border-black rounded-2xl space-y-2">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <ZapIcon className="h-5 w-5 text-black shrink-0" />
          <div>
            <h4 className="font-display text-sm font-black uppercase tracking-wide text-black">
              Manual Adjustments Mode Active
            </h4>
            <p className="text-xs font-bold text-neutral-800">
              Drag and drop or tap player names to swap them between courts or the sitting pool.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {hasModifications && (
            <button
              type="button"
              onClick={onReset}
              className="min-h-11 px-3 rounded-lg bg-white border-2 border-black text-sm font-bold hover:bg-neutral-100 shadow-[2px_2px_0px_0px_#000]"
            >
              ↺ Reset to Algorithm
            </button>
          )}
        </div>
      </div>

      {hasModifications && (
        <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-amber-300 border-2 border-black text-xs font-bold">
          <AlertTriangleIcon className="h-3.5 w-3.5 shrink-0" />
          <span>{modificationCount} manual position {modificationCount === 1 ? "change" : "changes"} active</span>
        </div>
      )}
    </div>
  );
}

/** The tap-to-swap helper: who is selected, and a way to cancel. */
export function SelectedPlayerBar({ name, onCancel }: { name: string; onCancel: () => void }) {
  return (
    <div className="sticky top-4 z-30 p-3 bg-accent border-[3px] border-black rounded-2xl flex items-center justify-between gap-3 motion-safe:animate-pulse">
      <div className="flex items-center gap-2">
        <span className="text-base font-bold flex items-center gap-1.5">
          <TargetIcon className="h-4 w-4 shrink-0" />
          <span>Selected:</span>
        </span>
        <span className="px-2 py-0.5 rounded-lg bg-white border-2 border-black font-black text-sm">
          {name}
        </span>
        <span className="text-xs font-bold text-neutral-800 hidden sm:inline">
          Tap another player to swap, or tap an open slot / sitting pool.
        </span>
      </div>
      <button
        type="button"
        onClick={onCancel}
        className="min-h-11 px-3 rounded-lg bg-white border-2 border-black text-sm font-bold hover:bg-neutral-100 shadow-[2px_2px_0px_0px_#000]"
      >
        Cancel
      </button>
    </div>
  );
}

/** Lists each court whose teams are not 1v1, 2v2 or 2v1. */
export function UnbalancedLineupAlert({ errors }: { errors: readonly string[] }) {
  return (
    <div role="alert" className="p-4 bg-danger border-[3px] border-black rounded-2xl text-black">
      <h4 className="font-display font-black uppercase text-sm mb-1 flex items-center gap-1.5">
        <AlertTriangleIcon className="h-4 w-4 shrink-0" />
        <span>Unbalanced Matchups Detected</span>
      </h4>
      <ul className="text-xs font-bold list-disc list-inside space-y-0.5">
        {errors.map((err, i) => (
          <li key={i}>{err}</li>
        ))}
      </ul>
    </div>
  );
}
