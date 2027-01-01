"use client";

import type { ReactNode } from "react";

export function SelectablePlayerCard({
  htmlFor,
  checked,
  onToggle,
  activeClassName,
  dataTestId,
  children,
}: {
  htmlFor: string;
  checked: boolean;
  onToggle: () => void;
  activeClassName: string;
  dataTestId?: string;
  children: ReactNode;
}) {
  return (
    <label
      htmlFor={htmlFor}
      data-testid={dataTestId}
      className={`flex items-center gap-3 p-3.5 rounded-xl border-2 transition-[transform,background-color,box-shadow,border-color,color,opacity] cursor-pointer select-none ${
        checked
          ? activeClassName
          : "bg-surface border-neutral-300 text-neutral-700 hover:border-black"
      }`}
    >
      <input
        id={htmlFor}
        type="checkbox"
        checked={checked}
        onChange={onToggle}
        className="w-5 h-5 rounded border-2 border-black accent-black cursor-pointer shrink-0"
      />
      {children}
    </label>
  );
}
