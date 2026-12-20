"use client";

import type { ReactNode, RefObject } from "react";

export function InfoTooltipTrigger({
  triggerRef,
  setShowTooltip,
  ariaLabel,
  dataTestId,
  icon,
  children,
}: {
  triggerRef: RefObject<HTMLButtonElement | null>;
  setShowTooltip: React.Dispatch<React.SetStateAction<boolean>>;
  ariaLabel: string;
  dataTestId?: string;
  icon: ReactNode;
  children?: ReactNode;
}) {
  return (
    <div
      className="relative inline-flex items-center"
      onMouseEnter={() => setShowTooltip(true)}
      onMouseLeave={() => setShowTooltip(false)}
    >
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setShowTooltip((prev) => !prev)}
        onFocus={() => setShowTooltip(true)}
        onBlur={() => setShowTooltip(false)}
        aria-label={ariaLabel}
        title={ariaLabel}
        data-testid={dataTestId}
        className="relative inline-flex h-4 w-4 items-center justify-center rounded-full border border-black/40 bg-neutral-100 text-neutral-700 hover:bg-neutral-200 hover:text-black transition-[transform,background-color,box-shadow,border-color,color,opacity] cursor-pointer before:absolute before:-inset-3.5 before:content-['']"
      >
        {icon}
      </button>
      {children}
    </div>
  );
}
