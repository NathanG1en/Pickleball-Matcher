"use client";

import React from "react";

export interface SegmentedTabItem<T extends string = string> {
  value: T;
  label: React.ReactNode;
  id?: string;
  ariaControls?: string;
  testId?: string;
  ariaLabel?: string;
}

export interface SegmentedTabsProps<T extends string = string> {
  items: readonly SegmentedTabItem<T>[];
  value: T;
  onChange: (value: T) => void;
  ariaLabel: string;
  dataTour?: string;
  dataTestId?: string;
  fullWidth?: boolean;
  disabled?: boolean;
  size?: "md" | "sm" | "xs";
  className?: string;
}

/**
 * Lime-accented segmented tab bar (white bordered container with crisp 2px border
 * and a lime bordered active tab). Used for primary 2-way / compact view switchers
 * such as Training Hub, Create Poll Invite mode, Drill Attempt drawer, Link Guest,
 * Open Play format switcher, and Group Privacy settings.
 */
export function SegmentedTabs<T extends string = string>({
  items,
  value,
  onChange,
  ariaLabel,
  dataTour,
  dataTestId,
  fullWidth = true,
  disabled = false,
  size = "md",
  className = "",
}: SegmentedTabsProps<T>) {
  const isXs = size === "xs";
  const isCompact = size === "sm" || isXs;

  const layoutClass = fullWidth
    ? "grid grid-flow-col auto-cols-fr w-full"
    : isXs
      ? "inline-flex w-fit"
      : "inline-flex w-full sm:w-auto";

  const containerSizeClass = isXs
    ? "gap-0.5 rounded-lg p-0.5"
    : size === "sm"
      ? "gap-0.5 rounded-xl p-0.5"
      : "gap-1 rounded-2xl p-1.5";

  const buttonSizeClass = isXs
    ? "relative min-h-6 rounded-md py-0.5 px-2 text-[11px] leading-tight whitespace-nowrap before:absolute before:-inset-y-2 before:inset-x-0 before:content-['']"
    : size === "sm"
      ? "relative min-h-7 rounded-[9px] py-1 px-2.5 text-xs before:absolute before:-inset-y-1.5 before:inset-x-0 before:content-['']"
      : "min-h-11 rounded-xl py-2 px-4 text-sm";

  const activeTabClass = isCompact
    ? "bg-accent text-black border border-black"
    : "bg-accent text-black border-2 border-black";

  const inactiveTabClass = isCompact
    ? "bg-transparent text-neutral-600 hover:text-black border border-transparent"
    : "bg-transparent text-neutral-600 hover:text-black border-2 border-transparent";

  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      data-tour={dataTour}
      data-testid={dataTestId}
      className={`${layoutClass} ${containerSizeClass} border-2 border-black bg-white${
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
            id={item.id}
            aria-selected={isActive}
            aria-controls={item.ariaControls}
            aria-label={item.ariaLabel}
            data-testid={item.testId}
            disabled={disabled}
            onClick={() => onChange(item.value)}
            className={`${
              fullWidth || isXs ? "" : "flex-1 sm:flex-initial "
            }${buttonSizeClass} font-black transition-[background-color,border-color,color] cursor-pointer disabled:cursor-not-allowed disabled:opacity-60 select-none touch-manipulation ${
              isActive ? activeTabClass : inactiveTabClass
            }`}
          >
            {item.label}
          </button>
        );
      })}
    </div>
  );
}
