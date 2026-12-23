"use client";

import React from "react";
import Link from "next/link";
import { XIcon } from "@/components/ui/icons";

export interface CloseButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  ariaLabel?: string;
  href?: string;
}

const BASE_CLOSE_BUTTON_CLASS =
  "flex h-9 w-9 shrink-0 items-center justify-center rounded-full border-2 border-black bg-white text-black shadow-[2px_2px_0px_0px_#000] hover:bg-neutral-100 active:translate-x-0.5 active:translate-y-0.5 active:shadow-[1px_1px_0px_0px_#000] transition-[transform,background-color,box-shadow] cursor-pointer touch-manipulation before:content-[''] before:absolute before:-inset-1";

/**
 * Canonical 36x36px neobrutalist close button with a 44x44px touch target.
 */
export function CloseButton({
  ariaLabel = "Close",
  href,
  className = "",
  ...props
}: CloseButtonProps) {
  const positionClass = /\b(absolute|fixed|sticky|relative)\b/.test(className) ? "" : "relative ";
  const combinedClass = `${positionClass}${BASE_CLOSE_BUTTON_CLASS}${className ? ` ${className}` : ""}`;
  if (href) {
    return (
      <Link href={href} aria-label={ariaLabel} className={combinedClass}>
        <XIcon className="h-4 w-4" />
      </Link>
    );
  }
  return (
    <button
      type="button"
      aria-label={ariaLabel}
      {...props}
      className={combinedClass}
    >
      <XIcon className="h-4 w-4" />
    </button>
  );
}
