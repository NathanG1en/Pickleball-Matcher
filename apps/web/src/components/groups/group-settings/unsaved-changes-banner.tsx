import type { ReactNode } from "react";

export function UnsavedChangesBanner({ children }: { children: ReactNode }) {
  return (
    <div
      role="status"
      className="flex items-center justify-between p-2.5 rounded-xl bg-amber-50 border-2 border-black text-amber-900 text-xs font-bold"
    >
      <span className="flex items-center gap-1.5">
        <span className="h-2 w-2 rounded-full bg-amber-500 motion-safe:animate-pulse" />
        <span>{children}</span>
      </span>
    </div>
  );
}
