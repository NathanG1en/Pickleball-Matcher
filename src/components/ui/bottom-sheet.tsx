"use client";

import React, { useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { Sheet } from "react-modal-sheet";
import { CloseButton } from "@/components/ui/close-button";
import { useDialogFocusTrap } from "@/components/ui/use-dialog-focus-trap";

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
  headerActions?: React.ReactNode;
  footer?: React.ReactNode;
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
  headerActions,
  footer,
  children,
  className = "",
}: BottomSheetProps) {
  const [shouldRender, setShouldRender] = useState(isOpen);
  const [prevIsOpen, setPrevIsOpen] = useState(isOpen);
  const containerRef = useRef<HTMLDivElement>(null);
  // react-modal-sheet calls the onCloseEnd it captured when the sheet closed,
  // after the close animation. If the sheet was reopened meanwhile, that
  // callback must see the current open state, not the one it closed with.
  const isOpenRef = useRef(isOpen);
  const isDesktop = useSyncExternalStore(
    subscribeMediaQuery,
    getIsDesktopSnapshot,
    getIsDesktopServerSnapshot,
  );

  useDialogFocusTrap(containerRef, isOpen);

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

  useLayoutEffect(() => {
    isOpenRef.current = isOpen;
  }, [isOpen]);

  const handleCloseEnd = useCallback(() => {
    if (!isOpenRef.current) {
      setShouldRender(false);
    }
    onCloseEnd?.();
  }, [onCloseEnd]);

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
        ref={containerRef}
        tabIndex={-1}
        unstyled
        role="dialog"
        aria-modal="true"
        aria-label={ariaLabel}
        data-testid={dataTestId}
        style={desktopContainerStyle}
        className={`w-full bg-surface border-t-[3px] border-x-[3px] border-b-0 border-black rounded-t-[24px] max-h-[85dvh] flex flex-col overflow-hidden focus:outline-none ${desktopClasses} ${className}`}
      >
        <Sheet.Header
          unstyled
          className="relative z-20 shrink-0 flex items-center justify-center min-h-[28px] pt-3 pb-1 md:min-h-0 md:h-0 md:p-0 bg-surface select-none cursor-grab active:cursor-grabbing md:cursor-default"
        >
          <div aria-hidden="true" className="w-12 h-1.5 rounded-full bg-neutral-300 md:hidden" />
          <div
            onPointerDown={(e) => e.stopPropagation()}
            className="absolute right-5 top-4 md:right-6 md:top-5 flex items-center gap-2"
          >
            {headerActions}
            <CloseButton
              onClick={onClose}
              ariaLabel={closeButtonAriaLabel}
              data-testid={closeButtonTestId}
            />
          </div>
        </Sheet.Header>

        <Sheet.Content unstyled>
          <div
            className={`px-5 pt-1 md:pt-5 md:px-6 space-y-4 ${
              footer
                ? "pb-4 md:pb-4"
                : "pb-[calc(2rem+env(safe-area-inset-bottom))] md:pb-6"
            }`}
          >
            {children}
          </div>
        </Sheet.Content>

        {footer && (
          <div
            data-testid="bottom-sheet-footer"
            className="shrink-0 border-t-2 border-black/10 bg-surface px-5 pt-2.5 pb-[calc(1rem+env(safe-area-inset-bottom))] md:px-6 md:py-3"
          >
            {footer}
          </div>
        )}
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
