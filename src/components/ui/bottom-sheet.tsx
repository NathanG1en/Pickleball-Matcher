"use client";

import React, { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { Sheet } from "react-modal-sheet";
import { XIcon } from "@/components/ui/icons";

const DESKTOP_MEDIA_QUERY = "(min-width: 768px)";

function subscribeMediaQuery(callback: () => void) {
  const mql = window.matchMedia(DESKTOP_MEDIA_QUERY);
  mql.addEventListener("change", callback);
  return () => mql.removeEventListener("change", callback);
}

function getIsDesktopSnapshot() {
  return window.matchMedia(DESKTOP_MEDIA_QUERY).matches;
}

function getIsDesktopServerSnapshot() {
  return false;
}

export interface BottomSheetProps {
  isOpen: boolean;
  onClose: () => void;
  onCloseEnd?: () => void;
  ariaLabel: string;
  dataTestId?: string;
  closeButtonTestId?: string;
  closeButtonAriaLabel?: string;
  desktopVariant?: "center" | "right";
  children: React.ReactNode;
  className?: string;
}

export function BottomSheet({
  isOpen,
  onClose,
  onCloseEnd,
  ariaLabel,
  dataTestId,
  closeButtonTestId,
  closeButtonAriaLabel = "Close",
  desktopVariant = "center",
  children,
  className = "",
}: BottomSheetProps) {
  const [shouldRender, setShouldRender] = useState(isOpen);
  const [prevIsOpen, setPrevIsOpen] = useState(isOpen);
  const isDesktop = useSyncExternalStore(
    subscribeMediaQuery,
    getIsDesktopSnapshot,
    getIsDesktopServerSnapshot,
  );

  if (isOpen !== prevIsOpen) {
    setPrevIsOpen(isOpen);
    if (isOpen) {
      setShouldRender(true);
    }
  }

  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);

    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen, onClose]);

  const handleCloseEnd = useCallback(() => {
    if (!isOpen) {
      setShouldRender(false);
    }
    onCloseEnd?.();
  }, [isOpen, onCloseEnd]);

  if (!shouldRender) {
    return null;
  }

  const desktopClasses =
    desktopVariant === "right"
      ? "md:max-w-[420px] md:border-l-[3px] md:border-y-0 md:border-r-0 md:rounded-none md:rounded-l-[24px] md:max-h-none md:h-full"
      : "md:max-w-lg md:border-[3px] md:rounded-2xl md:max-h-[85vh]";

  const desktopContainerStyle: React.CSSProperties | undefined = isDesktop
    ? desktopVariant === "right"
      ? { left: "auto", right: 0, top: 0, bottom: 0 }
      : { left: 0, right: 0, top: 0, bottom: 0, margin: "auto" }
    : undefined;

  return (
    <Sheet
      isOpen={isOpen}
      onClose={onClose}
      onCloseEnd={handleCloseEnd}
      detent={isDesktop && desktopVariant === "right" ? "full" : "content"}
      disableDrag={isDesktop}
      unstyled
      style={{ zIndex: 50 }}
    >
      <Sheet.Container
        unstyled
        role="dialog"
        aria-modal="true"
        aria-label={ariaLabel}
        data-testid={dataTestId}
        style={desktopContainerStyle}
        className={`w-full bg-[#FFFDF7] border-t-[3px] border-x-[3px] border-b-0 border-black rounded-t-[24px] max-h-[85dvh] flex flex-col overflow-hidden ${desktopClasses} ${className}`}
      >
        <Sheet.Header
          unstyled
          className="relative z-10 shrink-0 flex items-center justify-center min-h-[44px] md:min-h-[56px] px-5 pt-3.5 pb-2 md:px-6 md:pt-5 md:pb-3 bg-[#FFFDF7] select-none cursor-grab active:cursor-grabbing md:cursor-default"
        >
          <div aria-hidden="true" className="w-12 h-1.5 rounded-full bg-neutral-300 md:hidden" />
          <button
            type="button"
            onClick={onClose}
            onPointerDown={(e) => e.stopPropagation()}
            aria-label={closeButtonAriaLabel}
            data-testid={closeButtonTestId}
            className="absolute right-5 top-2.5 md:right-6 md:top-4 p-1.5 rounded-xl border-2 border-black bg-white text-black hover:bg-neutral-100 active:scale-95 transition-transform duration-100 cursor-pointer touch-manipulation"
          >
            <XIcon className="w-4 h-4" />
          </button>
        </Sheet.Header>

        <Sheet.Content
          unstyled
          scrollClassName="px-5 pt-2 pb-[max(1.25rem,env(safe-area-inset-bottom))] md:px-6 md:pb-6 space-y-4"
        >
          {children}
        </Sheet.Content>
      </Sheet.Container>

      <Sheet.Backdrop
        unstyled
        aria-label={closeButtonAriaLabel}
        onClick={onClose}
        className="bg-black/55 backdrop-blur-[2px] border-0"
      />
    </Sheet>
  );
}
