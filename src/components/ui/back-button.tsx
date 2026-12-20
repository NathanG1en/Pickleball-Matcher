"use client";

import React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronLeftIcon } from "@/components/ui/icons";
import { IntentPrefetchLink } from "@/components/ui/intent-prefetch-link";

export interface BackButtonProps {
  fallbackHref?: string;
  href?: string;
  label?: React.ReactNode;
  ariaLabel?: string;
  title?: string;
  variant?: "pill" | "icon" | "inline";
  prefetchIntent?: boolean;
  className?: string;
  onClick?: (event: React.MouseEvent<HTMLButtonElement | HTMLAnchorElement>) => void;
}

const variantClasses: Record<NonNullable<BackButtonProps["variant"]>, string> = {
  pill:
    "inline-flex items-center justify-center gap-1.5 shrink-0 min-h-11 px-3 py-2 rounded-xl bg-white border-2 border-black font-bold text-sm leading-tight text-black shadow-[2px_2px_0px_0px_#000] hover:bg-neutral-50 active:translate-x-0.5 active:translate-y-0.5 active:shadow-[1px_1px_0px_0px_#000] transition-[transform,background-color,box-shadow] cursor-pointer",
  icon:
    "inline-flex items-center justify-center shrink-0 w-11 h-11 rounded-xl bg-white border-2 border-black text-black shadow-[2px_2px_0px_0px_#000] hover:bg-neutral-50 active:translate-x-0.5 active:translate-y-0.5 active:shadow-[1px_1px_0px_0px_#000] transition-[transform,background-color,box-shadow] cursor-pointer",
  inline:
    "relative inline-flex items-center gap-1 font-bold text-sm text-black hover:text-neutral-700 active:translate-x-0.5 active:translate-y-0.5 transition-transform cursor-pointer before:absolute before:-inset-x-2 before:-inset-y-3.5 before:content-['']",
};

export function BackButton({
  fallbackHref = "/",
  href,
  label = "← Back",
  ariaLabel = "Go back",
  title,
  variant = "pill",
  prefetchIntent = false,
  className = "",
  onClick,
}: BackButtonProps) {
  const router = useRouter();

  const buttonClass = `${variantClasses[variant]}${className ? ` ${className}` : ""}`;
  const content = variant === "icon" ? <ChevronLeftIcon className="w-5 h-5" /> : label;

  if (href) {
    const LinkComponent = prefetchIntent ? IntentPrefetchLink : Link;
    return (
      <LinkComponent
        href={href}
        className={buttonClass}
        aria-label={ariaLabel}
        title={title}
        onClick={onClick}
      >
        {content}
      </LinkComponent>
    );
  }

  const handleBack = (event: React.MouseEvent<HTMLButtonElement>) => {
    if (onClick) {
      onClick(event);
      return;
    }
    if (typeof window !== "undefined") {
      const hasExternalReferrer =
        typeof document !== "undefined" &&
        Boolean(document.referrer) &&
        !document.referrer.startsWith(window.location.origin);

      if (window.history.length > 1 && !hasExternalReferrer) {
        router.back();
        return;
      }
    }
    router.push(fallbackHref);
  };

  return (
    <button
      type="button"
      onClick={handleBack}
      className={buttonClass}
      aria-label={ariaLabel}
      title={title}
    >
      {content}
    </button>
  );
}
