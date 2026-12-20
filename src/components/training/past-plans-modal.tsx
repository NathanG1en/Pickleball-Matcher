"use client";

import React, { useEffect, useRef } from "react";
import Link from "next/link";
import { XIcon, CheckIcon, CalendarIcon, ChevronDownIcon } from "@/components/ui/icons";
import { useDialogFocusTrap } from "@/components/ui/use-dialog-focus-trap";
import { formatWeekOf } from "@/lib/domain/training-calculator";
import { isGeneratedPlanTitle } from "@/components/training/plan-progress";
import type {
  PersonalTrainingPlanRecord,
  PersonalTrainingPlanItemRecord,
  ChallengeSkillCategory,
} from "@/lib/domain/types";

export interface PastPlanSummary {
  readonly plan: PersonalTrainingPlanRecord;
  readonly items: readonly PersonalTrainingPlanItemRecord[];
  readonly completedChallengeIds: readonly string[];
}

interface PastPlansModalProps {
  readonly isOpen: boolean;
  readonly onClose: () => void;
  readonly pastPlans: readonly PastPlanSummary[];
}

const categoryLabels: Record<ChallengeSkillCategory, string> = {
  dinking: "Dinking",
  third_shot: "Third Shot",
  resets: "Resets",
  volleys: "Volleys",
  serving: "Serving",
  conditioning: "Conditioning",
  strategy: "Strategy",
};

export function PastPlansModal({ isOpen, onClose, pastPlans }: PastPlansModalProps) {
  const [expandedPlanId, setExpandedPlanId] = React.useState<string | null>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  useDialogFocusTrap(dialogRef, isOpen);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="past-plans-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/55 backdrop-blur-[2px]"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        className="w-full max-w-2xl max-h-[90vh] flex flex-col bg-[#FFFDF7] border-[3px] border-black rounded-3xl overflow-hidden focus:outline-none"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="flex items-center justify-between p-4 sm:p-5 border-b-2 border-black bg-white shrink-0">
          <div className="flex items-center gap-2.5">
            <span className="w-8 h-8 rounded-xl bg-[#ccff00] border-2 border-black flex items-center justify-center shrink-0">
              <CalendarIcon className="w-4 h-4 text-black" />
            </span>
            <div>
              <h2 id="past-plans-title" className="font-display text-lg sm:text-xl font-black uppercase text-black leading-tight">
                Past Training Weeks
              </h2>
              <span className="text-xs font-bold text-neutral-600">
                {pastPlans.length} {pastPlans.length === 1 ? "past week" : "past weeks"} recorded
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close past weeks dialog"
            className="w-10 h-10 rounded-xl bg-white hover:bg-neutral-100 border-2 border-black flex items-center justify-center text-black font-bold shadow-[2px_2px_0px_0px_#000] active:translate-x-0.5 active:translate-y-0.5 transition-transform"
          >
            <XIcon className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body / Plan List */}
        <div className="overflow-y-auto p-4 sm:p-6 space-y-4 flex-1">
          {pastPlans.length === 0 ? (
            <div className="text-center py-10 px-4 space-y-3 bg-white rounded-2xl border-2 border-dashed border-black/20">
              <div className="w-12 h-12 rounded-2xl bg-neutral-100 border-2 border-black flex items-center justify-center mx-auto text-neutral-600">
                <CalendarIcon className="w-6 h-6" />
              </div>
              <h3 className="font-display text-base sm:text-lg font-black uppercase text-black">
                No Past Weeks Yet
              </h3>
              <p className="text-xs sm:text-sm font-medium text-neutral-600 max-w-sm mx-auto">
                As weeks pass, your training weeks, drill targets, and completion history will be archived here.
              </p>
            </div>
          ) : (
            pastPlans.map(({ plan, items, completedChallengeIds }) => {
              const weekLabel = formatWeekOf(plan.year, plan.weekNumber);
              const title = isGeneratedPlanTitle(plan.title) ? "Training Week" : plan.title;
              const completedCount = items.filter((i) => completedChallengeIds.includes(i.challengeId)).length;
              const totalCount = items.length;
              const percent = totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0;
              const isExpanded = expandedPlanId === plan.id;
              const isFullyDone = totalCount > 0 && completedCount === totalCount;

              return (
                <div
                  key={plan.id}
                  data-testid={`past-plan-card-${plan.year}-W${plan.weekNumber}`}
                  className="bg-white border-2 border-black rounded-2xl shadow-[3px_3px_0px_0px_#000] overflow-hidden transition-[transform,background-color,box-shadow,border-color,color,opacity]"
                >
                  <div className="p-4 sm:p-5 space-y-3">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <span className="text-xs font-bold text-neutral-600 block">
                          Week of {weekLabel}
                        </span>
                        <h3 className="font-display text-base sm:text-lg font-black uppercase text-black leading-tight">
                          {title}
                        </h3>
                      </div>

                      <div className="flex items-center gap-2">
                        <span
                          className={`text-xs font-black uppercase px-2.5 py-1 rounded-full border-2 ${
                            isFullyDone
                              ? "bg-[#ccff00] border-black text-black"
                              : completedCount > 0
                              ? "bg-neutral-100 border-black text-black"
                              : "bg-neutral-100 border-neutral-300 text-neutral-600"
                          }`}
                        >
                          {completedCount} / {totalCount} Drills {isFullyDone && "✓"}
                        </span>
                      </div>
                    </div>

                    {plan.focusNotes && (
                      <p className="text-xs font-medium text-neutral-700 bg-neutral-50 p-2.5 rounded-xl border border-black/10">
                        🎯 {plan.focusNotes}
                      </p>
                    )}

                    {/* Progress Bar */}
                    <div className="space-y-1">
                      <div className="w-full bg-neutral-200 h-2.5 rounded-full border border-black overflow-hidden">
                        <div
                          className="bg-[#ccff00] h-full transition-[transform,background-color,box-shadow,border-color,color,opacity] duration-300"
                          style={{ width: `${percent}%` }}
                        />
                      </div>
                      <div className="flex justify-between items-center text-[11px] font-bold text-neutral-500">
                        <span>{percent}% Completed</span>
                        <span>{completedCount} of {totalCount} Practiced</span>
                      </div>
                    </div>

                    {/* Actions Row */}
                    <div className="flex items-center justify-between gap-2 pt-1 border-t border-black/10">
                      <button
                        type="button"
                        onClick={() => setExpandedPlanId(isExpanded ? null : plan.id)}
                        className="inline-flex items-center gap-1.5 text-xs font-bold text-neutral-800 hover:text-black py-1.5 focus:outline-hidden"
                        aria-expanded={isExpanded}
                      >
                        <span>{isExpanded ? "Hide Plan Drills" : "View Plan Drills"}</span>
                        <ChevronDownIcon
                          className={`w-3.5 h-3.5 transition-transform duration-200 ${
                            isExpanded ? "rotate-180" : ""
                          }`}
                        />
                      </button>

                      <Link
                        href={`/training?year=${plan.year}&week=${plan.weekNumber}`}
                        onClick={onClose}
                        className="inline-flex items-center min-h-[36px] px-3 py-1.5 rounded-xl bg-white hover:bg-neutral-100 text-black border-2 border-black text-xs font-bold shadow-[1.5px_1.5px_0px_0px_#000] active:translate-x-0.5 active:translate-y-0.5 transition-transform"
                      >
                        View on Training Page →
                      </Link>
                    </div>
                  </div>

                  {/* Expanded Drill Details */}
                  {isExpanded && (
                    <div className="border-t-2 border-black bg-neutral-50/80 p-3.5 sm:p-4 space-y-2">
                      <h4 className="text-xs font-bold uppercase tracking-wider text-neutral-600 mb-2">
                        Drills in this plan
                      </h4>
                      {items.map((item) => {
                        const isDone = completedChallengeIds.includes(item.challengeId);
                        const challenge = item.challenge;
                        const categoryLabel = challenge?.skillCategory
                          ? categoryLabels[challenge.skillCategory] ?? challenge.skillCategory
                          : "Drill";

                        return (
                          <div
                            key={item.id}
                            className={`flex items-center justify-between gap-2 p-2.5 rounded-xl border-2 ${
                              isDone
                                ? "bg-white border-lime-600 text-black"
                                : "bg-white/80 border-neutral-300 text-neutral-700"
                            }`}
                          >
                            <div className="flex items-center gap-2 min-w-0 flex-1">
                              <span
                                className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 ${
                                  isDone
                                    ? "bg-[#ccff00] border-black text-black"
                                    : "border-neutral-400 bg-neutral-100"
                                }`}
                              >
                                {isDone && <CheckIcon className="w-3.5 h-3.5 stroke-3" />}
                              </span>
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <span className="text-[10px] font-black uppercase px-1.5 py-0.5 rounded bg-neutral-100 border border-neutral-300 text-neutral-700 shrink-0">
                                    {categoryLabel}
                                  </span>
                                  <span className="text-xs font-bold break-words leading-tight">
                                    {challenge?.title ?? "Practice Drill"}
                                  </span>
                                </div>
                                {item.targetBenchmark !== null && item.targetBenchmark !== undefined && (
                                  <span className="text-[11px] font-medium text-neutral-500 block">
                                    Target: {item.targetBenchmark}
                                  </span>
                                )}
                              </div>
                            </div>

                            <span
                              className={`text-[11px] font-black uppercase shrink-0 px-2 py-0.5 rounded-full border ${
                                isDone
                                  ? "bg-lime-100 border-lime-700 text-lime-900"
                                  : "bg-neutral-100 border-neutral-300 text-neutral-500"
                              }`}
                            >
                              {isDone ? "Practiced ✓" : "Incomplete"}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
