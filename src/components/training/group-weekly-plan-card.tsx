"use client";

import React, { useState } from "react";
import Link from "next/link";
import type { GroupTrainingPlanRecord, GroupTrainingPlanItemRecord, GroupRecord, TrainingResultRecord } from "@/lib/domain/types";
import { TargetIcon, CheckIcon } from "@/components/ui/icons";
import { InlineResultLogger, type RosterPlayerOption } from "@/components/training/inline-result-logger";
import { DrillPreviewDrawer } from "@/components/training/drill-preview-drawer";
import { PlanProgress, isGeneratedPlanTitle } from "@/components/training/plan-progress";
import { formatTargetDisplay } from "@/lib/domain/training-calculator";
import type { LastResultSummary } from "@/lib/domain/training-history";

export interface GroupWeeklyPlanCardProps {
  readonly group: Pick<GroupRecord, "id" | "name">;
  readonly plan: GroupTrainingPlanRecord;
  readonly items: readonly GroupTrainingPlanItemRecord[];
  readonly completedChallengeIds?: readonly string[];
  readonly weeklyAttemptCounts?: Readonly<Record<string, number>>;
  readonly currentUserId?: string | null;
  readonly rosterPlayers?: readonly RosterPlayerOption[];
  readonly isOrganizer?: boolean;
  /** Most recent result per drill id, shown as "Last time" in the logger. */
  readonly lastResults?: Readonly<Record<string, LastResultSummary>>;
  /** Personal best metric per drill id, shown in the drill preview drawer. */
  readonly personalBests?: Readonly<Record<string, number>>;
  /** Recent results per drill id, shown in the drill preview drawer. */
  readonly recentResultsByChallenge?: Readonly<Record<string, readonly TrainingResultRecord[]>>;
}

export function GroupWeeklyPlanCard({
  group,
  plan,
  items,
  completedChallengeIds = [],
  weeklyAttemptCounts = {},
  currentUserId,
  rosterPlayers = [],
  isOrganizer = false,
  lastResults = {},
  personalBests = {},
  recentResultsByChallenge = {},
}: GroupWeeklyPlanCardProps) {
  // Attempts saved in this view (per drill) that haven't been undone.
  const [sessionSaveCounts, setSessionSaveCounts] = useState<Record<string, number>>({});
  const [expandedItemId, setExpandedItemId] = useState<string | null>(null);
  const [previewItem, setPreviewItem] = useState<GroupTrainingPlanItemRecord | null>(null);

  const completedSet = new Set([
    ...completedChallengeIds,
    ...Object.keys(sessionSaveCounts).filter((id) => (sessionSaveCounts[id] ?? 0) > 0),
  ]);
  const adjustSessionSaves = (challengeId: string, delta: number) => {
    setSessionSaveCounts((prev) => ({
      ...prev,
      [challengeId]: Math.max(0, (prev[challengeId] ?? 0) + delta),
    }));
  };
  const completedCount = items.filter((i) => completedSet.has(i.challengeId)).length;

  return (
    <section
      data-testid={`group-training-plan-${group.id}`}
      className="bg-[#FFFDF7] border-2 border-black rounded-2xl p-4 sm:p-5 space-y-3.5 sm:space-y-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="w-6 h-6 rounded-md bg-[#ccff00] border-2 border-black flex items-center justify-center shrink-0">
            <TargetIcon className="w-3.5 h-3.5 text-black" />
          </span>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-display text-lg sm:text-xl font-black uppercase text-black leading-tight">
                {group.name}
              </h2>
              <span
                data-testid={`group-name-tag-${group.id}`}
                className="px-2 py-0.5 rounded-md bg-neutral-100 text-neutral-600 text-[11px] font-bold border border-black/15"
              >
                {isGeneratedPlanTitle(plan.title) ? "Group Plan" : plan.title}
              </span>
            </div>
          </div>
        </div>
      </div>

      {plan.focusNotes && (
        <p className="text-xs font-medium text-neutral-700 bg-neutral-50 p-2.5 rounded-xl border border-black/10">
          💡 <span className="font-bold">Coach Focus Notes:</span> {plan.focusNotes}
        </p>
      )}

      <PlanProgress completed={completedCount} total={items.length} />

      {/* Drill List Items: simple vertical list separated by subtle dividers */}
      <div className="rounded-xl border-2 border-black bg-white divide-y divide-black/15 overflow-hidden">
        {items.map((item) => {
          const baseAttempts = weeklyAttemptCounts[item.challengeId] ?? (completedSet.has(item.challengeId) ? 1 : 0);
          const attemptCount = Math.max(0, weeklyAttemptCounts[item.challengeId] !== undefined ? baseAttempts + (sessionSaveCounts[item.challengeId] ?? 0) : completedSet.has(item.challengeId) ? Math.max(1, sessionSaveCounts[item.challengeId] ?? 0) : 0);
          const isPracticed = attemptCount > 0;
          const isExpanded = expandedItemId === item.id;
          const targetValue = item.targetBenchmark ?? item.challenge?.defaultTargetGoal ?? null;
          const targetText =
            item.customGoalDescription ??
            (targetValue != null && item.challenge
              ? `Target: ${formatTargetDisplay({
                  trackingFormat: item.challenge.trackingFormat,
                  target: targetValue,
                  scoreUnit: item.challenge.scoreUnit,
                })}`
              : item.challenge?.scoreUnit ?? "");

          return (
            <div
              key={item.id}
              className="p-3 sm:p-3.5 transition-colors bg-white"
            >
              <div className="flex items-start justify-between gap-2.5">
                <div className="flex items-start gap-2.5 min-w-0 flex-1">
                  <span
                    className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 mt-0.5 ${
                      isPracticed
                        ? "bg-[#ccff00] border-black/50 text-black"
                        : "border-black/20 bg-neutral-100 text-transparent"
                    }`}
                    aria-label={isPracticed ? `${attemptCount} attempts this week` : "No attempts this week"}
                  >
                    {isPracticed && <CheckIcon className="w-3.5 h-3.5 stroke-3" />}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      {item.challenge ? (
                        <button
                          type="button"
                          onClick={() => setPreviewItem(item)}
                          className="text-sm font-semibold break-words leading-snug text-black hover:underline text-left cursor-pointer touch-manipulation"
                        >
                          {item.challenge.title}
                        </button>
                      ) : (
                        <span className="text-sm font-semibold break-words leading-snug text-black">
                          Drill
                        </span>
                      )}
                      {isPracticed && (
                        <span className="text-[11px] font-bold text-neutral-600 bg-neutral-100 px-1.5 py-0.5 rounded border border-black/10">
                          {attemptCount} {attemptCount === 1 ? "attempt" : "attempts"}
                        </span>
                      )}
                    </div>
                    {targetText && (
                      <span className="text-[11px] text-neutral-500 block mt-0.5 md:hidden">
                        {targetText}
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-2.5 shrink-0 mt-0.5">
                  {targetText && (
                    <span className="text-xs text-neutral-500 hidden md:inline-block max-w-[180px] text-right truncate">
                      {targetText}
                    </span>
                  )}

                  {item.challenge && (
                    <button
                      type="button"
                      onClick={() => setExpandedItemId(isExpanded ? null : item.id)}
                      className={`px-2.5 py-1 sm:px-3 sm:py-1.5 rounded-lg border text-xs sm:text-sm font-bold transition-all cursor-pointer touch-manipulation select-none ${
                        isExpanded
                          ? "bg-black text-[#ccff00] border-black"
                          : "bg-[#ccff00] hover:bg-[#b8e600] text-black border-black shadow-[1px_1px_0px_0px_#000] active:translate-x-0.5 active:translate-y-0.5"
                      }`}
                    >
                      {isExpanded ? "Close" : "+ Log Attempt"}
                    </button>
                  )}
                </div>
              </div>

              {/* Inline Logger */}
              {isExpanded && item.challenge && (
                <div className="mt-3 pt-3 border-t border-black/10">
                  <InlineResultLogger
                    challenge={item.challenge}
                    groupId={group.id}
                    planItemId={item.id}
                    rosterPlayers={rosterPlayers}
                    currentUserId={currentUserId}
                    initialOpen={true}
                    hideToggleButton={true}
                    onClose={() => setExpandedItemId(null)}
                    onResultSaved={() => adjustSessionSaves(item.challengeId, 1)}
                    onResultUndone={() => adjustSessionSaves(item.challengeId, -1)}
                    lastResult={lastResults[item.challengeId] ?? null}
                  />
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Footer link to dedicated group training view */}
      <div className="pt-1 flex flex-wrap items-center justify-between gap-2">
        <Link
          href={`/training?group=${group.id}`}
          className="inline-flex items-center px-3 py-1.5 rounded-lg bg-white hover:bg-neutral-50 text-black border border-black/20 text-xs font-bold transition-colors select-none"
        >
          Open Group Drills →
        </Link>
        {isOrganizer && (
          <Link
            href={`/g/${group.id}/training/plan/new?returnTo=/training`}
            className="inline-flex items-center px-3 py-1.5 rounded-lg bg-neutral-100 hover:bg-neutral-200 text-neutral-800 border border-black/20 text-xs font-bold transition-colors select-none"
          >
            Edit Group Plan
          </Link>
        )}
      </div>
      <DrillPreviewDrawer
        isOpen={Boolean(previewItem?.challenge)}
        onClose={() => setPreviewItem(null)}
        challenge={previewItem?.challenge ?? null}
        personalBest={previewItem ? (personalBests[previewItem.challengeId] ?? null) : null}
        recentResults={previewItem ? (recentResultsByChallenge[previewItem.challengeId] ?? []) : []}
        targetBenchmark={previewItem?.targetBenchmark ?? null}
        customGoalDescription={previewItem?.customGoalDescription ?? null}
        groupId={group.id}
      />
    </section>
  );
}

