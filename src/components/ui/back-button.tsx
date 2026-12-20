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
  prefetchIntent?: boolean;
  className?: string;
  onClick?: (event: React.MouseEvent<HTMLButtonElement | HTMLAnchorElement>) => void;
}

const baseClasses =
  "inline-flex items-center justify-center gap-1 shrink-0 min-h-11 pl-2.5 pr-3.5 py-2 rounded-xl bg-white border-2 border-black font-bold text-sm leading-tight text-black shadow-[2px_2px_0px_0px_#000] hover:bg-neutral-50 active:translate-x-0.5 active:translate-y-0.5 active:shadow-[1px_1px_0px_0px_#000] transition-[transform,background-color,box-shadow] cursor-pointer";

export function BackButton({
  fallbackHref = "/",
  href,
  label = "Back",
  ariaLabel = "Go back",
  title,
  prefetchIntent = false,
  className = "",
  onClick,
}: BackButtonProps) {
  const router = useRouter();

  const buttonClass = `${baseClasses}${className ? ` ${className}` : ""}`;
  const content = (
    <>
      <ChevronLeftIcon className="w-4 h-4 shrink-0 stroke-[2.5]" />
      <span>{label}</span>
    </>
  );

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
