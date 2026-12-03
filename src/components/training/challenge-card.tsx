"use client";

import React, { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { addDrillToPersonalPlanAction, removeDrillFromPersonalPlanAction } from "@/app/actions/training";
import type { ChallengeTemplateRecord } from "@/lib/domain/types";
import { formatMetricDisplay, formatTargetDisplay } from "@/lib/domain/training-calculator";
import type { LastResultSummary } from "@/lib/domain/training-history";
import { InlineResultLogger, type RosterPlayerOption } from "@/components/training/inline-result-logger";
import { ChevronDownIcon } from "@/components/ui/icons";
import { PickleballMedal } from "@/components/training/pickleball-medal";

export interface ChallengeCardProps {
  readonly challenge: ChallengeTemplateRecord;
  readonly personalBest?: number | null;
  readonly groupId?: string | null;
  readonly planItemId?: string | null;
  readonly targetBenchmark?: number | null;
  readonly customGoalDescription?: string | null;
  readonly rosterPlayers?: readonly RosterPlayerOption[];
  readonly currentUserId?: string | null;
  readonly isCompletedThisWeek?: boolean;
  readonly activeCategory?: string;
  readonly isInPersonalPlan?: boolean;
  readonly lastResult?: LastResultSummary | null;
  /** When set, the category badge filters in place instead of navigating. */
  readonly onCategorySelect?: (category: string) => void;
}

const categoryLabels: Record<string, string> = {
  dinking: "Dinking",
  third_shot: "Third Shot Drop",
  serving: "Serving",
  volleys: "Volleys",
  resets: "Resets",
  conditioning: "Conditioning",
  strategy: "Strategy",
};

export function ChallengeCard({
  challenge,
  personalBest,
  groupId,
  planItemId,
  targetBenchmark,
  customGoalDescription,
  rosterPlayers = [],
  currentUserId,
  isCompletedThisWeek = false,
  activeCategory,
  isInPersonalPlan = false,
  lastResult = null,
  onCategorySelect,
}: ChallengeCardProps) {
  const router = useRouter();
  const [instructionsOpen, setInstructionsOpen] = useState(false);
  const currentPB = personalBest;
  const completed = isCompletedThisWeek;
  const [prevIsInPersonalPlan, setPrevIsInPersonalPlan] = useState(isInPersonalPlan);
  const [inPersonalPlan, setInPersonalPlan] = useState(isInPersonalPlan);
  if (isInPersonalPlan !== prevIsInPersonalPlan) {
    setPrevIsInPersonalPlan(isInPersonalPlan);
    setInPersonalPlan(isInPersonalPlan);
  }
  const [isAdding, startAddTransition] = useTransition();
  const [pendingAction, setPendingAction] = useState<"adding" | "removing" | null>(null);
  const [planFeedback, setPlanFeedback] = useState<string | null>(null);

  const categoryLabel = categoryLabels[challenge.skillCategory] ?? challenge.skillCategory;
  const badgeTitle =
    activeCategory === challenge.skillCategory ? "Clear category filter" : `Filter by ${categoryLabel}`;

  const filterHref =
    activeCategory === challenge.skillCategory
      ? groupId
        ? `/training?group=${groupId}`
        : "/training"
      : groupId
      ? `/training?group=${groupId}&category=${challenge.skillCategory}`
      : `/training?category=${challenge.skillCategory}`;

  return (
    <div
      data-testid={`challenge-card-${challenge.id}`}
      className="bg-[#FFFDF7] border-2 border-black rounded-2xl p-4 sm:p-5 flex flex-col justify-between overflow-hidden max-w-full"
    >
      <div>
        {/* Badges header row */}
        <div className="flex flex-wrap items-center justify-between gap-1.5 mb-2.5">
          <div className="flex flex-wrap items-center gap-1.5">
            {onCategorySelect ? (
              <button
                type="button"
                onClick={() => onCategorySelect(challenge.skillCategory)}
                aria-pressed={activeCategory === challenge.skillCategory}
                className={`px-2 py-0.5 rounded-lg text-xs sm:text-xs font-bold transition-colors border select-none cursor-pointer inline-block ${
                activeCategory === challenge.skillCategory
                  ? "bg-black text-[#ccff00] border-black shadow-[1px_1px_0px_0px_#000]"
                  : "bg-black text-[#ccff00] hover:bg-neutral-800 border-black"
              }`}
                title={badgeTitle}
              >
                {categoryLabel}
              </button>
            ) : (
              <Link
                href={filterHref}
                className={`px-2 py-0.5 rounded-lg text-xs sm:text-xs font-bold transition-colors border select-none cursor-pointer inline-block ${
                activeCategory === challenge.skillCategory
                  ? "bg-black text-[#ccff00] border-black shadow-[1px_1px_0px_0px_#000]"
                  : "bg-black text-[#ccff00] hover:bg-neutral-800 border-black"
              }`}
                title={badgeTitle}
              >
                {categoryLabel}
              </Link>
            )}

            {completed && (
              <span className="px-2 py-0.5 rounded-lg bg-[#ccff00] text-black text-xs sm:text-xs font-bold border border-black">
                Practiced
              </span>
            )}
          </div>

          {/* Add to Plan action */}
          <div className="flex items-center gap-1.5">
            {planFeedback && (
              <span className="text-xs font-bold text-neutral-600 motion-safe:animate-pulse">
                {planFeedback}
              </span>
            )}
            {challenge.participantFormat === "group" ? (
              <span
                data-testid={`badge-group-drill-${challenge.id}`}
                className="px-2.5 py-1 rounded-xl text-xs font-bold bg-neutral-100 text-neutral-600 border-2 border-neutral-300 select-none cursor-default"
                title="Group drills can only be added to group training plans"
              >
                Group Drill
              </span>
            ) : currentUserId ? (
              <button
                type="button"
                disabled={isAdding}
                onClick={() => {
                  const action = inPersonalPlan ? "removing" : "adding";
                  setPendingAction(action);
                  startAddTransition(async () => {
                    if (action === "removing") {
                      const res = await removeDrillFromPersonalPlanAction(challenge.id);
                      if (res.ok) {
                        setInPersonalPlan(false);
                        setPlanFeedback("Removed ✕");
                        router.refresh();
                        setTimeout(() => setPlanFeedback(null), 3000);
                      } else {
                        setPlanFeedback(res.error);
                        setTimeout(() => setPlanFeedback(null), 3500);
                      }
                    } else {
                      const res = await addDrillToPersonalPlanAction(challenge.id);
                      if (res.ok) {
                        setInPersonalPlan(true);
                        setPlanFeedback(res.data.alreadyPresent ? "In week" : "Added! ✓");
                        router.refresh();
                        setTimeout(() => setPlanFeedback(null), 3000);
                      } else {
                        setPlanFeedback(res.error);
                        setTimeout(() => setPlanFeedback(null), 3500);
                      }
                    }
                  });
                }}
                className={`px-3 py-1.5 rounded-xl border-2 border-black text-sm font-bold shadow-[2px_2px_0px_0px_#000] select-none touch-manipulation transition-colors cursor-pointer active:translate-x-[1px] active:translate-y-[1px] ${
                  inPersonalPlan
                    ? "bg-white hover:bg-neutral-100 text-black"
                    : "bg-[#ccff00] hover:bg-[#b8e600] text-black"
                }`}
                title={
                  inPersonalPlan
                    ? "In your training week — click to remove"
                    : "Add this drill to your training week"
                }
              >
                {isAdding
                  ? pendingAction === "removing"
                    ? "Removing..."
                    : "Adding..."
                  : inPersonalPlan
                  ? "In Week ✓"
                  : "+ Add to Week"}
              </button>
            ) : (
              <Link
                href="/player-login?returnTo=/training"
                className="px-3 py-1.5 rounded-xl border-2 border-black bg-white hover:bg-neutral-100 text-black text-sm font-bold shadow-[2px_2px_0px_0px_#000] active:translate-x-[1px] active:translate-y-[1px] transition-colors select-none touch-manipulation"
                title="Sign in to add this drill to your training week"
              >
                + Add to Week
              </Link>
            )}
          </div>
        </div>

        {/* Challenge title & summary */}
        <h3 className="font-display text-lg sm:text-xl font-black uppercase tracking-tight text-black mb-2.5 leading-snug">
          <Link
            href={`/training/drills/${challenge.id}${groupId ? `?group=${groupId}` : ""}`}
            className="hover:underline focus:underline"
          >
            {challenge.title}
          </Link>
        </h3>

        {(customGoalDescription || targetBenchmark != null) && (
          <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-lime-100 border border-lime-600/40 text-xs text-lime-950 mb-2.5 font-bold">
            <span className="text-xs font-bold bg-lime-300 px-1.5 py-0.5 rounded border border-lime-700 shrink-0">
              {targetBenchmark != null ? "Target" : "Goal"}
            </span>
            <span className="truncate">
              {targetBenchmark != null && customGoalDescription
                ? `${formatTargetDisplay({ trackingFormat: challenge.trackingFormat, target: targetBenchmark, scoreUnit: challenge.scoreUnit })} · ${customGoalDescription}`
                : targetBenchmark != null
                ? formatTargetDisplay({ trackingFormat: challenge.trackingFormat, target: targetBenchmark, scoreUnit: challenge.scoreUnit })
                : customGoalDescription}
            </span>
          </div>
        )}

        {/* Personal best: one compact line */}
        <div className="flex items-center gap-2 text-sm">
          <PickleballMedal
            rank={1}
            size={22}
            decorative
            // Greyed out until there's a result, so it never looks like a PB has been set.
            className={`shrink-0 ${currentPB !== null && currentPB !== undefined ? "" : "grayscale opacity-40"}`}
          />
          <span className="font-bold text-neutral-700">Personal Best:</span>
          <span className="font-display font-black text-black">
            {currentPB !== null && currentPB !== undefined
              ? formatMetricDisplay({
                  trackingFormat: challenge.trackingFormat,
                  metricValue: currentPB,
                  scoreUnit: challenge.scoreUnit,
                })
              : "No attempts yet"}
          </span>
          {currentPB !== null && currentPB !== undefined && (
            <Link
              href={`/training/drills/${challenge.id}${groupId ? `?group=${groupId}` : ""}`}
              aria-label={`${challenge.title} history`}
              className="ml-auto shrink-0 inline-flex min-h-11 items-center font-bold text-neutral-700 underline underline-offset-2 hover:text-black"
            >
              History
            </Link>
          )}
        </div>

        {/* Description, setup and target stay folded so the library is a scannable list. */}
        <div className="mt-1.5">
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              aria-expanded={instructionsOpen}
              onClick={() => setInstructionsOpen((prev) => !prev)}
              className="min-h-11 flex items-center gap-1.5 text-sm font-bold text-neutral-700 hover:text-black cursor-pointer touch-manipulation select-none"
            >
              <span>{instructionsOpen ? "Hide details" : "About this drill"}</span>
              <ChevronDownIcon
                className={`w-3.5 h-3.5 transition-transform ${instructionsOpen ? "rotate-180" : ""}`}
              />
            </button>
          </div>
          {instructionsOpen && (
            <div className="mt-1 p-3 bg-neutral-50 rounded-xl border border-black/10 text-xs text-neutral-700 space-y-2">
              <p className="leading-relaxed text-neutral-800">{challenge.description}</p>
              <div>
                <span className="font-bold text-xs text-neutral-600 block mb-0.5">How to practice</span>
                <p className="leading-relaxed">{challenge.instructions}</p>
              </div>
              {(targetBenchmark != null || challenge.defaultTargetGoal != null) && (
                <div>
                  <span className="font-bold text-xs text-neutral-600 block mb-0.5">Target Benchmark</span>
                  <p className="font-bold text-black">
                    {formatTargetDisplay({
                      trackingFormat: challenge.trackingFormat,
                      target: (targetBenchmark ?? challenge.defaultTargetGoal)!,
                      scoreUnit: challenge.scoreUnit,
                    })}
                  </p>
                </div>
              )}
            </div>
          )}
        </div>

        {(currentUserId || groupId) && (
          <InlineResultLogger
            challenge={challenge}
            groupId={groupId}
            planItemId={planItemId}
            rosterPlayers={rosterPlayers}
            currentUserId={currentUserId}
            lastResult={lastResult}
            onResultSaved={() => {
              if (!groupId && challenge.participantFormat !== "group") {
                setInPersonalPlan(true);
              }
            }}
          />
        )}
      </div>
    </div>
  );
}

