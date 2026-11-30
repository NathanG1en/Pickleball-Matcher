"use client";

import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { XIcon } from "@/components/ui/icons";

const TRANSITION_DURATION_MS = 230;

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
  const [entered, setEntered] = useState(false);
  const [dragOffsetY, setDragOffsetY] = useState(0);
  const [prevIsOpen, setPrevIsOpen] = useState(isOpen);
  const touchStartYRef = useRef<number | null>(null);

  if (isOpen !== prevIsOpen) {
    setPrevIsOpen(isOpen);
    if (isOpen) {
      setIsClosing(false);
      setDragOffsetY(0);
    } else {
      setIsClosing(true);
      setEntered(false);
    }
  }

  const shouldRender = isOpen || isClosing;

  useEffect(() => {
    if (isOpen) {
      let raf2: number | null = null;
      const raf1 = requestAnimationFrame(() => {
        raf2 = requestAnimationFrame(() => {
          setEntered(true);
        });
      });
      return () => {
        cancelAnimationFrame(raf1);
        if (raf2 !== null) cancelAnimationFrame(raf2);
      };
    }

    if (!isClosing) return;

    const timer = setTimeout(() => {
      setIsClosing(false);
      setDragOffsetY(0);
    }, TRANSITION_DURATION_MS);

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
    touchStartYRef.current = e.touches[0].clientY;
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (touchStartYRef.current === null || e.touches.length !== 1) return;
    const delta = e.touches[0].clientY - touchStartYRef.current;
    if (delta > 0) {
      setDragOffsetY(delta);
    }
  };

  const handleTouchEnd = () => {
    if (touchStartYRef.current === null) return;
    const shouldClose = dragOffsetY > 80;
    touchStartYRef.current = null;
    if (shouldClose) {
      onClose();
    } else {
      setDragOffsetY(0);
    }
  };

  const sheet = (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={ariaLabel}
      data-testid={dataTestId}
      className={`fixed inset-0 z-50 flex items-end md:items-center justify-center md:p-4 transition-opacity duration-200 ease-out ${
        entered ? "bg-black/60 opacity-100" : "bg-black/0 opacity-0"
      } ${!isOpen ? "pointer-events-none" : ""}`}
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div
        style={
          dragOffsetY > 0
            ? { transform: `translateY(${dragOffsetY}px)`, transition: "none" }
            : undefined
        }
        className={`w-full md:max-w-lg bg-[#FFFDF7] border-t-[3px] border-x-[3px] border-b-0 md:border-[3px] border-black rounded-t-[24px] md:rounded-2xl max-h-[85dvh] md:max-h-[85vh] overflow-y-auto overscroll-contain px-5 pt-2.5 pb-[max(1.25rem,env(safe-area-inset-bottom))] md:p-6 space-y-4 will-change-transform transition-[transform,opacity] duration-200 ease-out ${
          entered
            ? "translate-y-0 md:scale-100 opacity-100"
            : "translate-y-full md:translate-y-0 md:scale-95 opacity-0"
        } ${className}`}
      >
        <div
          className="relative flex items-center justify-center pt-1 pb-2 md:pt-0 md:pb-1 touch-none select-none cursor-grab active:cursor-grabbing md:cursor-default"
          onTouchStart={handleTouchStart}
          onTouchMove={handleTouchMove}
          onTouchEnd={handleTouchEnd}
        >
          <div aria-hidden="true" className="w-12 h-1.5 rounded-full bg-neutral-300 md:hidden" />
          <button
            type="button"
            onClick={onClose}
            aria-label={closeButtonAriaLabel}
            data-testid={closeButtonTestId}
            className="absolute right-0 top-0 p-1.5 rounded-xl border-2 border-black bg-white text-black hover:bg-neutral-100 active:translate-x-0.5 active:translate-y-0.5 transition-all cursor-pointer"
          >
            <XIcon className="w-4 h-4" />
          </button>
        </div>

        {children}
      </div>
    </div>
  );

  return typeof document !== "undefined" ? createPortal(sheet, document.body) : sheet;
}

