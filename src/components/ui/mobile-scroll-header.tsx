"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ChevronLeftIcon, SearchIcon } from "@/components/ui/icons";
import {
  isElementScrolledPastTop,
  shouldShowScrollHeader,
} from "@/lib/ui/mobile-scroll-header";

export interface MobileScrollHeaderProps {
  /** Inline page header / hero element observed for scroll-past. */
  readonly children?: React.ReactNode;
  /** Compact title displayed in the contextual bar once scrolled past. */
  readonly title: React.ReactNode;
  /** Optional compact subtitle displayed beneath the title (e.g. "@username"). */
  readonly subtitle?: string;
  /** Optional compact visual leading element inside the title block (e.g. avatar or mascot). */
  readonly leading?: React.ReactNode;
  /** Title alignment inside the bar. Defaults to "center". */
  readonly align?: "center" | "left";
  /** Optional compact back button link on the left side. */
  readonly backHref?: string;
  /** Optional click handler for the compact back button (used for multi-step flows). */
  readonly onBack?: () => void;
  /** Accessible label for the compact back button. Defaults to "Go back". */
  readonly backLabel?: string;
  /** Optional right-side slot (e.g. rating pill, live status pill, Sign In link). */
  readonly rightSlot?: React.ReactNode;
  /** Optional DOM element ID (e.g. search input) to scroll to and focus from a right-side search button. */
  readonly focusTargetId?: string;
  /** Accessible label for the search jump button. */
  readonly focusButtonLabel?: string;
  /** Accessible label for the contextual header region. */
  readonly ariaLabel?: string;
  /** Whether tapping the title smoothly scrolls back to the top. Defaults to true. */
  readonly tapToTop?: boolean;
  /** Optional className applied to the outer sentinel wrapper. */
  readonly className?: string;
  /** Optional test ID for the fixed contextual header bar. */
  readonly testId?: string;
  /** Initial visibility (primarily for testing). Defaults to false. */
  readonly defaultVisible?: boolean;
}

const compactIconButtonBase =
  "relative inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border-2 border-ink text-ink shadow-[var(--shadow-btn-sm)] active:translate-x-0.5 active:translate-y-0.5 active:shadow-[var(--shadow-btn-pressed)] transition-[transform,background-color,box-shadow] cursor-pointer select-none [-webkit-touch-callout:none] touch-manipulation disabled:opacity-60 disabled:cursor-not-allowed before:absolute before:-inset-1 before:content-['']";

export const MOBILE_SCROLL_ICON_BUTTON_CLASS = `${compactIconButtonBase} bg-white hover:bg-neutral-50`;

const compactIconButtonClass = MOBILE_SCROLL_ICON_BUTTON_CLASS;

export const MOBILE_SCROLL_ACCENT_ICON_BUTTON_CLASS = `${compactIconButtonBase} bg-accent hover:bg-accent-hover`;

function getScrollBehavior(): ScrollBehavior {
  if (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  ) {
    return "auto";
  }
  return "smooth";
}

/**
 * Mobile-only (`md:hidden`) contextual scroll header implementing iOS-style
 * large-title collapse. Wraps the page's inline top header and reveals a slim,
 * safe-area-aware cream bar (`bg-surface border-b-2 border-ink`) once the inline
 * header scrolls completely out of the viewport.
 */
export function MobileScrollHeader({
  children,
  title,
  subtitle,
  leading,
  align = "center",
  backHref,
  onBack,
  backLabel = "Go back",
  rightSlot,
  focusTargetId,
  focusButtonLabel = "Jump to search",
  ariaLabel = "Page header",
  tapToTop = true,
  className,
  testId = "mobile-scroll-header",
  defaultVisible = false,
}: MobileScrollHeaderProps) {
  const sentinelRef = useRef<HTMLDivElement>(null);
  const [isVisible, setIsVisible] = useState(defaultVisible);

  useEffect(() => {
    const el = sentinelRef.current;
    if (!el) return;

    const isMobileViewport = () =>
      typeof window === "undefined" ||
      typeof window.matchMedia !== "function" ||
      window.matchMedia("(max-width: 767px)").matches;

    const syncFromRect = () => {
      if (!isMobileViewport()) {
        setIsVisible(false);
        return;
      }
      const rect = el.getBoundingClientRect();
      setIsVisible(isElementScrolledPastTop(rect));
    };

    syncFromRect();

    const observer =
      typeof IntersectionObserver !== "undefined"
        ? new IntersectionObserver(
            (entries) => {
              const entry = entries[0];
              if (!entry) return;
              if (!isMobileViewport()) {
                setIsVisible(false);
                return;
              }
              const rect = entry.boundingClientRect;
              setIsVisible(
                rect.height > 0 &&
                  shouldShowScrollHeader(rect.top, entry.isIntersecting),
              );
            },
            { threshold: 0 },
          )
        : null;

    observer?.observe(el);
    window.addEventListener("scroll", syncFromRect, { passive: true });
    window.addEventListener("resize", syncFromRect, { passive: true });

    return () => {
      observer?.disconnect();
      window.removeEventListener("scroll", syncFromRect);
      window.removeEventListener("resize", syncFromRect);
    };
  }, []);

  const handleScrollToTop = () => {
    if (typeof window === "undefined") return;
    window.scrollTo({ top: 0, behavior: getScrollBehavior() });
  };

  const handleJumpToSearch = () => {
    if (typeof document === "undefined" || !focusTargetId) return;
    const target = document.getElementById(focusTargetId);
    if (target) {
      target.scrollIntoView({ behavior: getScrollBehavior(), block: "center" });
      if (typeof (target as HTMLElement).focus === "function") {
        // Delay focus slightly when smooth-scrolling so iOS doesn't jump mid-animation.
        window.setTimeout(() => {
          (target as HTMLElement).focus({ preventScroll: true });
        }, 180);
      }
      return;
    }
    handleScrollToTop();
  };

  const hasBack = Boolean(backHref || onBack);
  const hasRight = Boolean(rightSlot) || Boolean(focusTargetId);

  const backControl = onBack ? (
    <button
      type="button"
      onClick={onBack}
      aria-label={backLabel}
      className={compactIconButtonClass}
    >
      <ChevronLeftIcon className="h-4 w-4 stroke-[2.5]" />
    </button>
  ) : backHref ? (
    <Link
      href={backHref}
      aria-label={backLabel}
      className={compactIconButtonClass}
    >
      <ChevronLeftIcon className="h-4 w-4 stroke-[2.5]" />
    </Link>
  ) : null;

  const searchControl = focusTargetId ? (
    <button
      type="button"
      onClick={handleJumpToSearch}
      aria-label={focusButtonLabel}
      className={compactIconButtonClass}
    >
      <SearchIcon className="h-4 w-4 stroke-[2.5]" />
    </button>
  ) : null;

  const titleContent = (
    <span
      className={`flex min-w-0 items-center gap-2 ${
        align === "center" ? "justify-center" : "justify-start"
      }`}
    >
      {leading ? <span className="shrink-0 flex items-center">{leading}</span> : null}
      <span className="min-w-0 flex flex-col leading-none">
        <span className="font-display text-lg font-black uppercase tracking-tight text-ink truncate leading-none">
          {title}
        </span>
        {subtitle ? (
          <span className="text-[11px] font-bold text-neutral-600 truncate leading-tight mt-0.5">
            {subtitle}
          </span>
        ) : null}
      </span>
    </span>
  );

  return (
    <div className={className}>
      <div ref={sentinelRef}>{children}</div>
      {isVisible ? (
        <div
          role="region"
          aria-label={ariaLabel}
          data-testid={testId}
          data-visible="true"
          style={{ paddingTop: "env(safe-area-inset-top, 0px)" }}
          className="md:hidden fixed top-0 left-0 right-0 z-40 bg-surface border-b-2 border-ink mobile-scroll-header-enter"
        >
        <div
          className={
            align === "center"
              ? "mx-auto grid h-12 max-w-2xl grid-cols-[minmax(40px,auto)_minmax(0,1fr)_minmax(40px,auto)] items-center gap-2 px-3"
              : "mx-auto flex h-12 max-w-2xl items-center justify-between gap-2 px-3"
          }
        >
          {align === "center" ? (
            <>
              <div className="flex items-center justify-start">
                {backControl}
              </div>

              <div className="min-w-0 flex items-center justify-center">
                {tapToTop ? (
                  <button
                    type="button"
                    onClick={handleScrollToTop}
                    aria-label="Scroll to top"
                    className="inline-flex min-h-11 max-w-full items-center justify-center px-1 text-center cursor-pointer select-none [-webkit-touch-callout:none] touch-manipulation rounded-lg active:opacity-70 transition-opacity"
                  >
                    {titleContent}
                  </button>
                ) : (
                  <div className="min-w-0 max-w-full px-1">{titleContent}</div>
                )}
              </div>

              <div className="flex shrink-0 items-center justify-end gap-2">
                {searchControl}
                {rightSlot}
              </div>
            </>
          ) : (
            <>
              <div className="min-w-0 flex items-center gap-2">
                {hasBack ? backControl : null}
                {tapToTop ? (
                  <button
                    type="button"
                    onClick={handleScrollToTop}
                    aria-label="Scroll to top"
                    className="inline-flex min-h-11 max-w-full items-center text-left cursor-pointer select-none [-webkit-touch-callout:none] touch-manipulation rounded-lg active:opacity-70 transition-opacity"
                  >
                    {titleContent}
                  </button>
                ) : (
                  <div className="min-w-0 max-w-full">{titleContent}</div>
                )}
              </div>

              {hasRight ? (
                <div className="flex shrink-0 items-center justify-end gap-2">
                  {searchControl}
                  {rightSlot}
                </div>
              ) : null}
            </>
          )}
        </div>
      </div>
      ) : null}
    </div>
  );
}

/**
 * Compact status pill designed for the `rightSlot` of `MobileScrollHeader`
 * (e.g. Live session count, Poll status, Weekly training progress).
 */
export function MobileScrollStatusPill({
  label,
  tone = "neutral",
  href,
}: {
  readonly label: string;
  readonly tone?: "live" | "live-soft" | "accent" | "confirmed" | "neutral";
  readonly href?: string;
}) {
  const hasLiveDot = tone === "live" || tone === "live-soft";
  const toneClasses =
    tone === "accent"
      ? "bg-accent text-ink"
      : tone === "live-soft"
        ? "bg-accent-soft text-ink"
        : tone === "confirmed"
          ? "bg-emerald/20 text-ink"
          : tone === "live"
            ? "bg-white text-ink"
            : "bg-neutral-100 text-neutral-700";

  const interactiveHover =
    tone === "live-soft" || tone === "accent"
      ? "hover:bg-accent-hover"
      : "hover:bg-neutral-50";

  const interactiveClasses = href
    ? `shadow-[var(--shadow-btn-sm)] ${interactiveHover} active:translate-x-0.5 active:translate-y-0.5 active:shadow-[var(--shadow-btn-pressed)] transition-[transform,background-color,box-shadow] cursor-pointer`
    : "";

  const pillClasses = `inline-flex items-center gap-1.5 rounded-full border-2 border-ink px-2.5 py-0.5 text-xs font-black whitespace-nowrap select-none touch-manipulation ${toneClasses} ${interactiveClasses}`;

  const content = (
    <>
      {hasLiveDot ? (
        <span
          aria-hidden="true"
          className="h-2 w-2 rounded-full bg-emerald border border-ink shrink-0"
        />
      ) : null}
      <span className="font-mono">{label}</span>
    </>
  );

  if (href) {
    return (
      <Link href={href} className={pillClasses}>
        {content}
      </Link>
    );
  }

  return <span className={pillClasses}>{content}</span>;
}
