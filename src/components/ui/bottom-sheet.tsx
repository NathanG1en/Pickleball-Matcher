"use client";

import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { XIcon } from "@/components/ui/icons";

const EXIT_DURATION_MS = 260;

export interface BottomSheetProps {
  isOpen: boolean;
  onClose: () => void;
  ariaLabel: string;
  dataTestId?: string;
  closeButtonTestId?: string;
  closeButtonAriaLabel?: string;
  children: React.ReactNode;
  className?: string;
}

export function BottomSheet({
  isOpen,
  onClose,
  ariaLabel,
  dataTestId,
  closeButtonTestId,
  closeButtonAriaLabel = "Close",
  children,
  className = "",
}: BottomSheetProps) {
  const [isClosing, setIsClosing] = useState(false);
  const [dragOffsetY, setDragOffsetY] = useState(0);
  const [dragState, setDragState] = useState<"idle" | "dragging" | "snapping">("idle");
  const [prevIsOpen, setPrevIsOpen] = useState(isOpen);
  const touchStartYRef = useRef<number | null>(null);
  const lastTouchYRef = useRef<number>(0);
  const lastTouchTimeRef = useRef<number>(0);
  const velocityRef = useRef<number>(0);

  if (isOpen !== prevIsOpen) {
    setPrevIsOpen(isOpen);
    if (isOpen) {
      setIsClosing(false);
      setDragOffsetY(0);
      setDragState("idle");
    } else {
      setIsClosing(true);
      setDragState("idle");
    }
  }

  const shouldRender = isOpen || isClosing;

  useEffect(() => {
    if (isOpen || !isClosing) return;

    const timer = setTimeout(() => {
      setIsClosing(false);
      setDragOffsetY(0);
      setDragState("idle");
    }, EXIT_DURATION_MS);

    return () => clearTimeout(timer);
  }, [isOpen, isClosing]);

  useEffect(() => {
    if (!isOpen) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen, onClose]);

  if (!shouldRender) {
    return null;
  }

  const handleTouchStart = (e: React.TouchEvent) => {
    if (e.touches.length !== 1) return;
    if ((e.target as HTMLElement | null)?.closest("button")) return;
    const y = e.touches[0].clientY;
    touchStartYRef.current = y;
    lastTouchYRef.current = y;
    lastTouchTimeRef.current = performance.now();
    velocityRef.current = 0;
    setDragState("dragging");
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (touchStartYRef.current === null || e.touches.length !== 1) return;
    const y = e.touches[0].clientY;
    const now = performance.now();
    const dt = now - lastTouchTimeRef.current;
    if (dt > 0) {
      velocityRef.current = (y - lastTouchYRef.current) / dt;
    }
    lastTouchYRef.current = y;
    lastTouchTimeRef.current = now;

    const delta = y - touchStartYRef.current;
    if (delta > 0) {
      setDragOffsetY(delta);
    } else {
      // Subtle rubber-band resistance when dragging upward past the top edge
      setDragOffsetY(delta * 0.15);
    }
  };

  const handleTouchEnd = () => {
    if (touchStartYRef.current === null) return;
    const isFlickDown = velocityRef.current > 0.45 && dragOffsetY > 24;
    const shouldClose = dragOffsetY > 80 || isFlickDown;
    touchStartYRef.current = null;
    if (shouldClose) {
      setDragOffsetY(0);
      setDragState("idle");
      onClose();
    } else if (dragOffsetY !== 0) {
      setDragOffsetY(0);
      setDragState("snapping");
    } else {
      setDragState("idle");
    }
  };

  const dataState = isOpen ? "open" : "closing";
  const dragClass =
    dragState === "dragging"
      ? "sheet-panel-dragging"
      : dragState === "snapping"
        ? "sheet-panel-snap-back"
        : "";

  const sheet = (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={ariaLabel}
      data-testid={dataTestId}
      data-state={dataState}
      className={`sheet-backdrop fixed inset-0 z-50 flex items-end md:items-center justify-center md:p-4 bg-black/55 backdrop-blur-[2px] ${
        !isOpen ? "pointer-events-none" : ""
      }`}
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div
        data-state={dataState}
        style={
          dragState === "dragging"
            ? { transform: `translate3d(0, ${dragOffsetY}px, 0)` }
            : dragState === "snapping"
              ? { transform: "translate3d(0, 0, 0)" }
              : undefined
        }
        onTransitionEnd={(e) => {
          if (dragState === "snapping" && e.target === e.currentTarget && e.propertyName === "transform") {
            setDragState("idle");
          }
        }}
        className={`bottom-sheet-panel ${dragClass} w-full md:max-w-lg bg-[#FFFDF7] border-t-[3px] border-x-[3px] border-b-0 md:border-[3px] border-black rounded-t-[24px] md:rounded-2xl max-h-[85dvh] md:max-h-[85vh] flex flex-col overflow-hidden ${className}`}
      >
        <div
          className="relative shrink-0 flex items-center justify-center px-5 pt-3.5 pb-2 md:px-6 md:pt-6 md:pb-2 bg-[#FFFDF7] touch-none select-none cursor-grab active:cursor-grabbing md:cursor-default"
          onTouchStart={handleTouchStart}
          onTouchMove={handleTouchMove}
          onTouchEnd={handleTouchEnd}
          onTouchCancel={handleTouchEnd}
        >
          <div aria-hidden="true" className="w-12 h-1.5 rounded-full bg-neutral-300 md:hidden" />
          <button
            type="button"
            onClick={onClose}
            aria-label={closeButtonAriaLabel}
            data-testid={closeButtonTestId}
            className="absolute right-5 top-2.5 md:right-6 md:top-5 p-1.5 rounded-xl border-2 border-black bg-white text-black hover:bg-neutral-100 active:scale-95 transition-transform duration-100 cursor-pointer touch-manipulation"
          >
            <XIcon className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-5 pt-2 pb-[max(1.25rem,env(safe-area-inset-bottom))] md:px-6 md:pb-6 space-y-4">
          {children}
        </div>
      </div>
    </div>
  );

  return typeof document !== "undefined" ? createPortal(sheet, document.body) : sheet;
}
