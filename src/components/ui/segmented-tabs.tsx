"use client";

import React from "react";

export interface SegmentedTabItem<T extends string = string> {
  value: T;
  label: React.ReactNode;
  testId?: string;
  ariaLabel?: string;
}

export interface SegmentedTabsProps<T extends string = string> {
  items: readonly SegmentedTabItem<T>[];
  value: T;
  onChange: (value: T) => void;
  ariaLabel: string;
  dataTour?: string;
  fullWidth?: boolean;
  className?: string;
}

/**
 * Lime-accented segmented tab bar (white bordered container with 3px shadow
 * and a lime bordered active tab). Used for primary 2-way / compact view switchers
 * such as Training Hub, Create Poll Invite mode, and the Drill Attempt drawer.
 */
export function SegmentedTabs<T extends string = string>({
  items,
  value,
  onChange,
  ariaLabel,
  dataTour,
  fullWidth = true,
  className = "",
}: SegmentedTabsProps<T>) {
  const layoutClass = fullWidth
    ? "grid grid-flow-col auto-cols-fr w-full"
    : "inline-flex w-full sm:w-auto";

  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      data-tour={dataTour}
      className={`${layoutClass} gap-1 rounded-2xl border-2 border-black bg-white p-1.5 shadow-[3px_3px_0px_0px_#000]${
        className ? ` ${className}` : ""
      }`}
    >
      {items.map((item) => {
        const isActive = item.value === value;
        return (
          <button
            key={item.value}
            type="button"
            role="tab"
            aria-selected={isActive}
            aria-label={item.ariaLabel}
            data-testid={item.testId}
            onClick={() => onChange(item.value)}
            className={`${
              fullWidth ? "" : "flex-1 sm:flex-initial "
            }min-h-11 rounded-xl py-2 px-4 text-sm font-black transition-[background-color,border-color,color] cursor-pointer select-none touch-manipulation ${
              isActive
                ? "bg-[#ccff00] text-black border-2 border-black"
                : "bg-transparent text-neutral-600 hover:text-black border-2 border-transparent"
            }`}
          >
            {item.label}
          </button>
        );
      })}
    </div>
  );
}
