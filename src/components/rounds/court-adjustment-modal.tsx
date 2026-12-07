"use client";

import { useEffect, useState } from "react";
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

function formatChoiceSubtext(courts: (2 | 3 | 4)[]): string {
  const doubles = courts.filter((c) => c === 4).length;
  const twoVOne = courts.filter((c) => c === 3).length;
  const singles = courts.filter((c) => c === 2).length;

  const parts: string[] = [];
  if (doubles > 0) {
    parts.push(`${doubles} ${doubles === 1 ? "Double" : "Doubles"}`);
  }
  if (twoVOne > 0) {
    parts.push(`${twoVOne} 2v1`);
  }
  if (singles > 0) {
    parts.push(`${singles} Singles`);
  }
  return parts.join(" + ");
}

function getChoiceDisplayTitle(choice: CourtChoice, presentCount: number): string {
  if (choice.id === "doubles_rotate" && presentCount >= 4) {
    return "Doubles Only";
  }
  return choice.title;
}

export function CourtAdjustmentModal({
  isOpen,
  presentCount,
  courtCount,
  configCapacity,
  initialCourtSizes,
  choices,
  isPending,
  onApplyChoice,
  onApplyCustom,
  onClose,
}: CourtAdjustmentModalProps) {
  const [view, setView] = useState<"presets" | "custom">("presets");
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
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#111111]/65 p-0 sm:p-4"
      onClick={onClose}
      data-testid="court-adjustment-modal-backdrop"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="court-adjustment-modal-title"
        data-testid="court-adjustment-modal"
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-md bg-[#FAF8F3] border-t-2 border-x-2 sm:border-2 border-[#111111] rounded-t-2xl sm:rounded-2xl shadow-[0_-4px_0_0_#111111] sm:shadow-[4px_4px_0px_0px_#111111] p-5 sm:p-6 space-y-4 max-h-[90dvh] overflow-y-auto"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h3
              id="court-adjustment-modal-title"
              className="font-display text-lg sm:text-xl font-black uppercase tracking-tight text-[#111111] leading-tight"
            >
              {presentCount} {presentCount === 1 ? "Player" : "Players"} &bull;{" "}
              {view === "presets" ? "Adjust Courts" : "Custom Setup"}
            </h3>
            <p className="text-sm font-semibold text-neutral-700 mt-1">
              {view === "presets"
                ? `${courtCount} ${courtCount === 1 ? "court needs" : "courts need"} ${configCapacity} ${configCapacity === 1 ? "spot" : "spots"}. Pick a format:`
                : "Set spots per court and apply to regenerate."}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            data-testid="court-adjustment-close-button"
            className="shrink-0 w-9 h-9 rounded-xl bg-[#FFFFFF] border-2 border-[#111111] shadow-[2px_2px_0px_0px_#111111] hover:bg-neutral-100 active:translate-x-0.5 active:translate-y-0.5 flex items-center justify-center text-sm font-black text-[#111111] cursor-pointer"
          >
            ✕
          </button>
        </div>

        {view === "presets" ? (
          <>
            {/* Interactive Option Cards */}
            <div className="space-y-3">
              {choices.map((choice) => {
                const isZeroSitting = choice.sitting === 0;
                const displayTitle = getChoiceDisplayTitle(choice, presentCount);
                const subtext = formatChoiceSubtext(choice.courts);

                return (
                  <button
                    key={choice.id}
                    type="button"
                    disabled={isPending}
                    onClick={() => onApplyChoice(choice)}
                    data-testid={`court-adjustment-choice-${choice.id}`}
                    className="w-full text-left bg-[#FFFFFF] border-2 border-[#111111] rounded-xl p-4 shadow-[3px_3px_0px_0px_#111111] hover:bg-[#B8F226]/15 active:translate-x-0.5 active:translate-y-0.5 transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <span className="font-display text-base font-black uppercase tracking-tight text-[#111111] block">
                          {displayTitle}
                        </span>
                        <span className="text-xs sm:text-sm font-bold text-neutral-600 block mt-0.5">
                          {subtext}
                        </span>
                      </div>
                      <span
                        className={`shrink-0 whitespace-nowrap rounded-full px-3 py-1 text-xs font-black border-[1.5px] border-[#111111] ${
                          isZeroSitting
                            ? "bg-[#B8F226] text-[#111111]"
                            : "bg-[#FAF8F3] text-[#92400E]"
                        }`}
                      >
                        {choice.badge}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Footer Action */}
            <div className="pt-1 flex items-center justify-end">
              <button
                type="button"
                onClick={openCustomView}
                data-testid="custom-court-setup-button"
                className="whitespace-nowrap text-sm font-black text-[#111111] hover:underline cursor-pointer py-1"
              >
                Custom court setup &rarr;
              </button>
            </div>
          </>
        ) : (
          <div className="space-y-4" data-testid="custom-court-setup-view">
            {/* Court Count Stepper */}
            <div className="bg-[#FFFFFF] border-2 border-[#111111] rounded-xl p-3.5 flex items-center justify-between gap-3">
              <div>
                <span className="font-display text-sm font-black uppercase tracking-tight text-[#111111] block">
                  Courts
                </span>
                <span className="text-xs font-semibold text-neutral-600 block">
                  {isCustomOverCapacity
                    ? `${customCapacity} spots exceeds ${presentCount} players`
                    : `${customCapacity} spots · ${customSitting} sitting`}
                </span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  aria-label="Decrease courts"
                  disabled={customCourtCount <= 1 || isPending}
                  onClick={handleDecreaseCourts}
                  className="w-9 h-9 rounded-lg bg-[#FFFFFF] border-2 border-[#111111] shadow-[2px_2px_0px_0px_#111111] hover:bg-neutral-100 active:translate-x-0.5 active:translate-y-0.5 disabled:opacity-40 disabled:cursor-not-allowed font-black text-base text-[#111111] cursor-pointer"
                >
                  -
                </button>
                <span
                  className="font-display text-lg font-black text-[#111111] min-w-[28px] text-center"
                  data-testid="custom-court-count-value"
                >
                  {customCourtCount}
                </span>
                <button
                  type="button"
                  aria-label="Increase courts"
                  disabled={customCourtCount >= maxCourts || isPending}
                  onClick={handleIncreaseCourts}
                  className="w-9 h-9 rounded-lg bg-[#FFFFFF] border-2 border-[#111111] shadow-[2px_2px_0px_0px_#111111] hover:bg-neutral-100 active:translate-x-0.5 active:translate-y-0.5 disabled:opacity-40 disabled:cursor-not-allowed font-black text-base text-[#111111] cursor-pointer"
                >
                  +
                </button>
              </div>
            </div>

            {/* Per-Court Size Selectors */}
            <div className="bg-[#FFFFFF] border-2 border-[#111111] rounded-xl divide-y divide-neutral-200">
              {activeCustomSizes.map((size, index) => (
                <div
                  key={index}
                  className="flex items-center justify-between gap-3 px-3.5 py-2.5"
                >
                  <span className="text-sm font-black text-[#111111]">
                    Court {index + 1}
                  </span>
                  <div className="flex items-center gap-1.5" role="group" aria-label={`Court ${index + 1} format`}>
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
                          className={`px-2.5 py-1 rounded-lg text-xs font-black border-[1.5px] cursor-pointer transition-colors ${
                            active
                              ? "bg-[#B8F226] border-[#111111] text-[#111111]"
                              : "bg-[#FAF8F3] border-neutral-300 text-neutral-700 hover:border-[#111111]"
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
            <div className="flex items-center justify-between gap-3 pt-1">
              <button
                type="button"
                onClick={() => setView("presets")}
                disabled={isPending}
                className="whitespace-nowrap text-sm font-black text-neutral-700 hover:text-[#111111] cursor-pointer py-2"
              >
                &larr; Back
              </button>
              <button
                type="button"
                disabled={isPending || isCustomOverCapacity}
                onClick={() => onApplyCustom(customCourtCount, activeCustomSizes)}
                data-testid="apply-custom-courts-button"
                className="whitespace-nowrap px-4 py-2.5 rounded-xl bg-[#B8F226] border-2 border-[#111111] shadow-[3px_3px_0px_0px_#111111] hover:brightness-95 active:translate-x-0.5 active:translate-y-0.5 disabled:opacity-40 disabled:cursor-not-allowed text-sm font-black text-[#111111] cursor-pointer"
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
