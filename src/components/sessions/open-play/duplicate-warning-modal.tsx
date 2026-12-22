"use client";

import React, { useEffect, useRef } from "react";

import { useDialogFocusTrap } from "@/components/ui/use-dialog-focus-trap";

export interface DuplicateWarningModalProps {
  readonly team1Score: number;
  readonly team2Score: number;
  readonly onCancel: () => void;
  readonly onConfirm: () => void;
}

export function DuplicateWarningModal({
  team1Score,
  team2Score,
  onCancel,
  onConfirm,
}: DuplicateWarningModalProps) {
  const dialogRef = useRef<HTMLElement>(null);
  useDialogFocusTrap(dialogRef, true);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onCancel();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onCancel]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-[2px] p-4"
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget) onCancel();
      }}
    >
      <section
        ref={dialogRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby="duplicate-game-title"
        className="w-full max-w-md space-y-4 rounded-2xl border-[3px] border-black bg-surface p-6 sm:p-7 focus:outline-none"
      >
        <h2 id="duplicate-game-title" className="font-display text-2xl font-black uppercase tracking-tight">
          Same game?
        </h2>
        <p className="text-sm font-bold text-neutral-700 leading-relaxed">
          A game with these players and score ({team1Score}–{team2Score}) is already in this session.
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2">
          <button
            type="button"
            onClick={onCancel}
            data-testid="duplicate-modal-cancel-button"
            className="rounded-2xl border-2 border-black bg-white hover:bg-neutral-100 px-4 py-3 text-center text-sm font-bold shadow-[2px_2px_0px_0px_#000] active:translate-x-0.5 active:translate-y-0.5 transition-[transform,background-color,box-shadow,border-color,color,opacity] cursor-pointer"
          >
            It&apos;s a Duplicate
          </button>
          <button
            type="button"
            onClick={onConfirm}
            data-testid="duplicate-modal-confirm-button"
            className="rounded-2xl border-2 border-black bg-accent hover:bg-accent-hover px-4 py-3 text-center text-sm font-bold shadow-[2px_2px_0px_0px_#000] active:translate-x-0.5 active:translate-y-0.5 transition-[transform,background-color,box-shadow,border-color,color,opacity] cursor-pointer"
          >
            It&apos;s a New Game
          </button>
        </div>
      </section>
    </div>
  );
}
