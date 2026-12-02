"use client";

import React from "react";
import Link from "next/link";
import { BottomSheet } from "@/components/ui/bottom-sheet";
import { PickleballMedal } from "@/components/training/pickleball-medal";
import { formatMetricDisplay, formatTargetDisplay } from "@/lib/domain/training-calculator";
import { formatLastResultValue, formatShortDate } from "@/lib/domain/training-history";
import type { ChallengeTemplateRecord, TrainingResultRecord } from "@/lib/domain/types";

export interface DrillPreviewDrawerProps {
  readonly isOpen: boolean;
  readonly onClose: () => void;
  readonly challenge: ChallengeTemplateRecord | null;
  readonly personalBest?: number | null;
  readonly recentResults?: readonly TrainingResultRecord[];
  readonly targetBenchmark?: number | null;
  readonly customGoalDescription?: string | null;
  readonly groupId?: string | null;
}

export function DrillPreviewDrawer({
  isOpen,
  onClose,
  challenge,
  personalBest = null,
  recentResults = [],
  targetBenchmark = null,
  customGoalDescription = null,
  groupId = null,
}: DrillPreviewDrawerProps) {
  if (!challenge) return null;

  const effectiveTarget = targetBenchmark ?? challenge.defaultTargetGoal ?? null;
  const targetText =
    customGoalDescription ??
    (effectiveTarget != null
      ? `Target: ${formatTargetDisplay({
          trackingFormat: challenge.trackingFormat,
          target: effectiveTarget,
          scoreUnit: challenge.scoreUnit,
        })}`
      : null);

  const historyHref = `/training/drills/${challenge.id}${groupId ? `?group=${encodeURIComponent(groupId)}` : ""}`;
  const visibleResults = recentResults.slice(0, 5);

  return (
    <BottomSheet
      isOpen={isOpen}
      onClose={onClose}
      ariaLabel={`${challenge.title} recent results and personal best`}
      dataTestId="drill-preview-drawer"
      closeButtonAriaLabel="Close drill details"
    >
      <div className="space-y-4">
        {/* Header */}
        <div className="pr-8">
          <h2 className="font-display text-xl sm:text-2xl font-black uppercase tracking-tight text-black leading-tight">
            {challenge.title}
          </h2>
          {targetText && (
            <p className="text-xs font-bold text-neutral-600 mt-1">{targetText}</p>
          )}
        </div>

        {/* Personal Best */}
        <div
          data-testid="drawer-personal-best"
          className="flex items-center gap-3 p-3.5 rounded-2xl bg-white border-2 border-black"
        >
          <PickleballMedal
            rank={1}
            size={32}
            decorative
            className={`shrink-0 ${personalBest != null ? "" : "grayscale opacity-40"}`}
          />
          <div className="min-w-0 flex-1">
            <span className="text-xs font-bold text-neutral-600 block">Personal Best</span>
            <span className="font-display text-xl font-black text-black leading-tight block">
              {personalBest != null
                ? formatMetricDisplay({
                    trackingFormat: challenge.trackingFormat,
                    metricValue: personalBest,
                    scoreUnit: challenge.scoreUnit,
                  })
                : "No attempts yet"}
            </span>
          </div>
        </div>

        {/* Recent Results */}
        <div className="space-y-2">
          <h3 className="text-xs font-bold uppercase tracking-wide text-neutral-600">
            Recent Results
          </h3>
          {visibleResults.length > 0 ? (
            <ul className="rounded-2xl border-2 border-black bg-white divide-y divide-black/10 overflow-hidden">
              {visibleResults.map((r) => {
                const formatted = formatLastResultValue(challenge, {
                  scorePrimary: r.scorePrimary,
                  scoreSecondary: r.scoreSecondary ?? null,
                  metricValue: r.metricValue,
                });
                const dateObj = r.recordedAt instanceof Date ? r.recordedAt : new Date(r.recordedAt);
                const dateLabel = formatShortDate(dateObj);
                const partners = (r.participants ?? [])
                  .filter((p) => p.role === "partner" && p.playerName)
                  .map((p) => p.playerName!);

                return (
                  <li key={r.id} className="px-3.5 py-2.5 flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <span className="font-display text-sm font-black text-black block">
                        {formatted}
                      </span>
                      <span className="text-xs font-medium text-neutral-600 block">
                        {dateObj.toLocaleDateString("en-US", { weekday: "short" })}, {dateLabel}
                        {partners.length > 0 ? ` · with ${partners.join(", ")}` : ""}
                      </span>
                      {r.notes && (
                        <span className="text-xs text-neutral-500 italic block mt-0.5">
                          &ldquo;{r.notes}&rdquo;
                        </span>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          ) : (
            <div className="p-4 rounded-2xl border-2 border-dashed border-black/20 bg-white text-center">
              <p className="text-xs font-medium text-neutral-600">
                No attempts recorded yet. Log an attempt from your plan to start tracking progress.
              </p>
            </div>
          )}
        </div>

        {/* Full History Link */}
        <Link
          href={historyHref}
          onClick={onClose}
          className="inline-flex items-center justify-center w-full min-h-[44px] py-2.5 px-4 rounded-xl bg-[#ccff00] hover:bg-[#b8e600] text-black border-2 border-black text-sm font-bold shadow-[2px_2px_0px_0px_#000] active:translate-x-[1px] active:translate-y-[1px] transition-colors touch-manipulation select-none"
        >
          View Full History →
        </Link>
      </div>
    </BottomSheet>
  );
}

