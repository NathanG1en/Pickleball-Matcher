"use client";

import React from "react";
import { XIcon } from "@/components/ui/icons";

export interface CloseButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  ariaLabel?: string;
}

/**
 * Canonical 44x44px neobrutalist close button (matches LinkGuestModal / Modal / BottomSheet).
 */
export function CloseButton({
  ariaLabel = "Close",
  className = "",
  ...props
}: CloseButtonProps) {
  return (
    <button
      type="button"
      aria-label={ariaLabel}
      {...props}
      className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full border-2 border-black bg-white text-black shadow-[2px_2px_0px_0px_#000] hover:bg-neutral-100 active:translate-x-0.5 active:translate-y-0.5 active:shadow-[1px_1px_0px_0px_#000] transition-[transform,background-color,box-shadow] cursor-pointer touch-manipulation${
        className ? ` ${className}` : ""
      }`}
    >
      <XIcon className="h-4 w-4" />
    </button>
  );
}
