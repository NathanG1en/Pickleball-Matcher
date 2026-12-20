"use client";

import { useEffect, useRef, useState } from "react";
import { useDialogFocusTrap } from "@/components/ui/use-dialog-focus-trap";
import type { CourtChoice } from "@/lib/matchmaking/court-rebalance";

interface CourtAdjustmentModalProps {
  isOpen: boolean;
  presentCount: number;
  courtCount: number;
  configCapacity: number;
  initialCourtSizes: (2 | 3 | 4)[];
  choices: CourtChoice[];
  isPending: boolean;
  onApplyChoice: (choice: CourtChoice) => void;
  onApplyCustom: (courtCount: number, courtPlayerCounts: (2 | 3 | 4)[]) => void;
  onClose: () => void;
}

function getChoiceDisplayTitle(choice: CourtChoice, presentCount: number): string {
  if (choice.id === "doubles_rotate") {
    return presentCount >= 4 ? "Doubles" : choice.title;
  }

  const hasDoubles = choice.courts.includes(4);
  const hasTwoVOne = choice.courts.includes(3);
  const hasSingles = choice.courts.includes(2);

  const labels: string[] = [];
  if (hasDoubles) labels.push("Doubles");
  if (hasTwoVOne) labels.push("2v1");
  if (hasSingles) labels.push("Singles");

  return labels.length > 0 ? labels.join(" + ") : choice.title;
}

export interface CourtPresetCardProps {
  choice: CourtChoice;
  presentCount: number;
  courtCount: number;
  isSelected?: boolean;
  disabled?: boolean;
  testId?: string;
  onClick: () => void;
}

export function CourtPresetCard({
  choice,
  presentCount,
  courtCount,
  isSelected = false,
  disabled = false,
  testId,
  onClick,
}: CourtPresetCardProps) {
  const isZeroSitting = choice.sitting === 0;
  const displayTitle = getChoiceDisplayTitle(choice, presentCount);
  const totalSlots = Math.max(courtCount, choice.courts.length);
  const useShortCourtPrefix = totalSlots > 4;

  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      data-testid={testId}
      className={`w-full text-left border-2 border-black rounded-xl p-3.5 shadow-[3px_3px_0px_0px_#000] active:translate-x-0.5 active:translate-y-0.5 transition-[transform,background-color,box-shadow,border-color,color,opacity] cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed space-y-2.5 ${
        isSelected
          ? "bg-[#B8F226]/20 text-black"
          : "bg-[#FFFFFF] text-black hover:bg-[#B8F226]/10"
      }`}
    >
      {/* Card Top Row: Bigger Format Title + Right-Aligned Resting Status */}
      <div className="flex items-center justify-between gap-2">
        <span className="font-display text-lg sm:text-xl font-black uppercase tracking-tight text-black truncate">
          {displayTitle}
        </span>
        <span
          className={`shrink-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-black border-[1.5px] border-black ${
            isZeroSitting
              ? "bg-[#B8F226] text-black"
              : "bg-[#FAF8F3] text-[#92400E]"
          }`}
        >
          {isZeroSitting ? "0 resting" : `${choice.sitting} resting`}
        </span>
      </div>

      {/* Centered Math Expression Row: Black Court Counts + Gray Plus Signs + Gray Court Labels Underneath */}
      <div className="flex flex-wrap items-start justify-center gap-x-2.5 gap-y-1.5">
        {Array.from({ length: totalSlots }, (_, idx) => {
          const size = choice.courts[idx];
          const isUnused = size === undefined;

          return (
            <div key={idx} className="inline-flex items-start gap-2.5">
              {idx > 0 && (
                <span
                  aria-hidden="true"
                  className="font-display text-lg sm:text-xl font-bold text-neutral-600 leading-none pt-0.5"
                >
                  +
                </span>
              )}
              <div className="inline-flex flex-col items-center text-center min-w-[32px]">
                <span
                  className={`font-display text-xl sm:text-2xl font-black leading-none ${
                    isUnused ? "text-neutral-600" : "text-black"
                  }`}
                >
                  {isUnused ? "—" : size}
                </span>
                <span className="text-[11px] font-semibold text-neutral-500 leading-tight mt-1 whitespace-nowrap">
                  {useShortCourtPrefix ? `C${idx + 1}` : `Court ${idx + 1}`}
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </button>
  );
}

export function CourtAdjustmentModal({
  isOpen,
  presentCount,
  courtCount,
  initialCourtSizes,
  choices,
  isPending,
  onApplyChoice,
  onApplyCustom,
  onClose,
}: CourtAdjustmentModalProps) {
  const [view, setView] = useState<"presets" | "custom">("presets");
  const dialogRef = useRef<HTMLDivElement>(null);
  useDialogFocusTrap(dialogRef, isOpen);
  const [customCourtCount, setCustomCourtCount] = useState<number>(Math.max(1, courtCount));
  const [customSizes, setCustomSizes] = useState<(2 | 3 | 4)[]>(
    initialCourtSizes.length > 0 ? initialCourtSizes : [4]
  );

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const maxCourts = Math.min(32, Math.max(1, Math.floor(presentCount / 2)));

  const openCustomView = () => {
    const safeCount = Math.min(maxCourts, Math.max(1, courtCount));
    const seeded: (2 | 3 | 4)[] = Array.from({ length: safeCount }, (_, i) => {
      const existing = initialCourtSizes[i];
      return existing === 2 || existing === 3 || existing === 4 ? existing : 4;
    });
    setCustomCourtCount(safeCount);
    setCustomSizes(seeded);
    setView("custom");
  };

  const handleDecreaseCourts = () => {
    if (customCourtCount <= 1) return;
    const nextCount = customCourtCount - 1;
    setCustomCourtCount(nextCount);
    setCustomSizes((prev) => prev.slice(0, nextCount));
  };

  const handleIncreaseCourts = () => {
    if (customCourtCount >= maxCourts) return;
    const nextCount = customCourtCount + 1;
    setCustomCourtCount(nextCount);
    setCustomSizes((prev) => {
      const next = [...prev];
      while (next.length < nextCount) {
        next.push(4);
      }
      return next.slice(0, nextCount);
    });
  };

  const handleSetCourtSize = (index: number, size: 2 | 3 | 4) => {
    setCustomSizes((prev) => prev.map((val, i) => (i === index ? size : val)));
  };

  const activeCustomSizes = customSizes.slice(0, customCourtCount);
  const customCapacity = activeCustomSizes.reduce((sum, s) => sum + s, 0);
  const isCustomOverCapacity = customCapacity > presentCount;
  const customSitting = Math.max(0, presentCount - customCapacity);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/65 p-0 sm:p-4"
      onClick={onClose}
      data-testid="court-adjustment-modal-backdrop"
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby="court-adjustment-modal-title"
        data-testid="court-adjustment-modal"
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-md bg-[#FFFDF7] border-t-2 border-x-2 sm:border-[3px] border-black rounded-t-2xl sm:rounded-2xl p-4 sm:p-5 space-y-3 max-h-[90dvh] overflow-y-auto focus:outline-none"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h3
              id="court-adjustment-modal-title"
              className="font-display text-base sm:text-lg font-black uppercase tracking-tight text-black leading-tight"
            >
              {presentCount} {presentCount === 1 ? "PLAYER" : "PLAYERS"} &middot; {courtCount}{" "}
              {courtCount === 1 ? "COURT" : "COURTS"}
            </h3>
            <p className="text-xs sm:text-sm font-semibold text-neutral-600 mt-0.5">
              {view === "presets" ? "Choose a format" : "Set spots per court"}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            data-testid="court-adjustment-close-button"
            className="shrink-0 w-11 h-11 rounded-xl bg-white border-2 border-black shadow-[2px_2px_0px_0px_#000] hover:bg-neutral-100 active:translate-x-0.5 active:translate-y-0.5 active:shadow-[1px_1px_0px_0px_#000] flex items-center justify-center text-sm font-black text-black cursor-pointer transition-[transform,background-color,box-shadow]"
          >
            ✕
          </button>
        </div>

        {view === "presets" ? (
          <>
            {/* Compact Format Option Cards */}
            <div className="space-y-2.5">
              {choices.map((choice) => (
                <CourtPresetCard
                  key={choice.id}
                  choice={choice}
                  presentCount={presentCount}
                  courtCount={courtCount}
                  disabled={isPending}
                  testId={`court-adjustment-choice-${choice.id}`}
                  onClick={() => onApplyChoice(choice)}
                />
              ))}
            </div>

            {/* Secondary Footer Action */}
            <div className="pt-0.5 flex items-center justify-end">
              <button
                type="button"
                onClick={openCustomView}
                data-testid="custom-court-setup-button"
                className="whitespace-nowrap text-xs font-bold text-neutral-600 hover:text-black hover:underline cursor-pointer py-1"
              >
                Custom court setup &rarr;
              </button>
            </div>
          </>
        ) : (
          <div className="space-y-3" data-testid="custom-court-setup-view">
            {/* Court Count Stepper */}
            <div className="bg-[#FFFFFF] border-2 border-black rounded-xl p-3 flex items-center justify-between gap-3">
              <div>
                <span className="font-display text-sm font-black uppercase tracking-tight text-black block">
                  Courts
                </span>
                <span className="text-xs font-semibold text-neutral-600 block">
                  {isCustomOverCapacity
                    ? `${customCapacity} spots exceeds ${presentCount} players`
                    : `${customCapacity} spots · ${customSitting} resting`}
                </span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  aria-label="Decrease courts"
                  disabled={customCourtCount <= 1 || isPending}
                  onClick={handleDecreaseCourts}
                  className="relative w-10 h-10 rounded-xl bg-white border-2 border-black shadow-[2px_2px_0px_0px_#000] hover:bg-neutral-100 active:translate-x-0.5 active:translate-y-0.5 disabled:opacity-40 disabled:cursor-not-allowed font-black text-base text-black cursor-pointer before:absolute before:-inset-1 before:content-['']"
                >
                  -
                </button>
                <span
                  className="font-display text-lg font-black text-black min-w-[24px] text-center"
                  data-testid="custom-court-count-value"
                >
                  {customCourtCount}
                </span>
                <button
                  type="button"
                  aria-label="Increase courts"
                  disabled={customCourtCount >= maxCourts || isPending}
                  onClick={handleIncreaseCourts}
                  className="relative w-10 h-10 rounded-xl bg-white border-2 border-black shadow-[2px_2px_0px_0px_#000] hover:bg-neutral-100 active:translate-x-0.5 active:translate-y-0.5 disabled:opacity-40 disabled:cursor-not-allowed font-black text-base text-black cursor-pointer before:absolute before:-inset-1 before:content-['']"
                >
                  +
                </button>
              </div>
            </div>

            {/* Per-Court Size Selectors */}
            <div className="bg-[#FFFFFF] border-2 border-black rounded-xl divide-y divide-neutral-200">
              {activeCustomSizes.map((size, index) => (
                <div
                  key={index}
                  className="flex items-center justify-between gap-2 px-3 py-2"
                >
                  <span className="text-xs sm:text-sm font-black text-black">
                    Court {index + 1}
                  </span>
                  <div className="flex items-center gap-1" role="group" aria-label={`Court ${index + 1} format`}>
                    {([
                      { value: 4 as const, label: "2v2" },
                      { value: 3 as const, label: "2v1" },
                      { value: 2 as const, label: "1v1" },
                    ]).map((option) => {
                      const active = size === option.value;
                      return (
                        <button
                          key={option.value}
                          type="button"
                          disabled={isPending}
                          onClick={() => handleSetCourtSize(index, option.value)}
                          aria-pressed={active}
                          className={`px-2 py-1 rounded-lg text-xs font-black border-[1.5px] cursor-pointer transition-colors ${
                            active
                              ? "bg-[#B8F226] border-black text-black"
                              : "bg-[#FAF8F3] border-neutral-300 text-neutral-700 hover:border-black"
                          }`}
                        >
                          {option.label} ({option.value})
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>

            {/* Custom View Footer */}
            <div className="flex items-center justify-between gap-3 pt-0.5">
              <button
                type="button"
                onClick={() => setView("presets")}
                disabled={isPending}
                className="whitespace-nowrap text-xs font-bold text-neutral-600 hover:text-black cursor-pointer py-1.5"
              >
                &larr; Back
              </button>
              <button
                type="button"
                disabled={isPending || isCustomOverCapacity}
                onClick={() => onApplyCustom(customCourtCount, activeCustomSizes)}
                data-testid="apply-custom-courts-button"
                className="whitespace-nowrap px-4 py-2 rounded-xl bg-[#B8F226] border-2 border-black shadow-[3px_3px_0px_0px_#000] hover:brightness-95 active:translate-x-0.5 active:translate-y-0.5 disabled:opacity-40 disabled:cursor-not-allowed text-xs sm:text-sm font-black text-black cursor-pointer"
              >
                Apply &amp; Regenerate
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
