"use client";

import React, { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { addDrillToPersonalPlanAction, removeDrillFromPersonalPlanAction } from "@/app/actions/training";
import type { ChallengeTemplateRecord, TrainingResultRecord } from "@/lib/domain/types";
import { formatMetricDisplay, formatTargetDisplay } from "@/lib/domain/training-calculator";
import { formatDrillSkillLevelLabel } from "@/lib/domain/drill-skill-levels";
import type { LastResultSummary } from "@/lib/domain/training-history";
import { InlineResultLogger, type RosterPlayerOption } from "@/components/training/inline-result-logger";
import { EditableTargetBenchmark } from "@/components/training/editable-target-benchmark";
import { Button } from "@/components/ui/button";
import { ExternalLinkIcon } from "@/components/ui/icons";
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
  readonly recentResults?: readonly TrainingResultRecord[];
  /** When set, the category badge filters in place instead of navigating. */
  readonly onCategorySelect?: (category: string) => void;
  /** When set, clicking the card body opens a pop-out modal/drawer for this drill. */
  readonly onOpenPopout?: () => void;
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
  recentResults = [],
  onCategorySelect,
  onOpenPopout,
}: ChallengeCardProps) {
  const router = useRouter();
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
  const skillLevelLabel = formatDrillSkillLevelLabel(challenge.skillLevels);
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

  const handleCardClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!onOpenPopout) return;
    const target = e.target as HTMLElement | null;
    if (target?.closest("button, a, input, select, textarea, form")) {
      return;
    }
    onOpenPopout();
  };

  const renderEditableBenchmark = () => (
    <EditableTargetBenchmark
      challengeId={challenge.id}
      challengeTitle={challenge.title}
      trackingFormat={challenge.trackingFormat}
      scoreUnit={challenge.scoreUnit}
      targetBenchmark={targetBenchmark}
      defaultTargetGoal={challenge.defaultTargetGoal}
      canEdit={true}
      onUpdated={() => setInPersonalPlan(true)}
    />
  );

  return (
    <div
      data-testid={`challenge-card-${challenge.id}`}
      onClick={handleCardClick}
      className={`bg-surface border-2 border-black rounded-2xl p-3.5 sm:p-4 flex flex-col justify-between overflow-hidden max-w-full ${
        onOpenPopout ? "cursor-pointer hover:bg-white transition-colors" : ""
      }`}
    >
      <div>
        {/* Top row: Challenge title on left + Add to Week always anchored top-right */}
        <div className="flex items-start justify-between gap-2.5 mb-1.5">
          <h3 className="min-w-0 flex-1 font-display text-lg sm:text-xl font-black uppercase tracking-tight text-black leading-tight">
            <Link
              href={`/training/drills/${challenge.id}${groupId ? `?group=${groupId}` : ""}`}
              className="hover:underline focus:underline"
            >
              {challenge.title}
            </Link>
          </h3>

          {/* Add to Week action */}
          <div className="flex items-center gap-1.5 shrink-0">
            {planFeedback && (
              <span className="text-xs font-bold text-neutral-600 motion-safe:animate-pulse">
                {planFeedback}
              </span>
            )}
            {challenge.participantFormat === "group" ? (
              <span
                data-testid={`badge-group-drill-${challenge.id}`}
                className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-neutral-100 text-neutral-600 border-2 border-neutral-300 select-none cursor-default whitespace-nowrap"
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
                className={`px-3 py-1 rounded-full border-2 border-black text-xs font-bold shadow-[2px_2px_0px_0px_#000] select-none touch-manipulation transition-colors cursor-pointer whitespace-nowrap active:translate-x-[1px] active:translate-y-[1px] ${
                  inPersonalPlan
                    ? "bg-white hover:bg-neutral-100 text-black"
                    : "bg-accent hover:bg-accent-hover text-black"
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
                className="px-3 py-1 rounded-full border-2 border-black bg-white hover:bg-neutral-100 text-black text-xs font-bold shadow-[2px_2px_0px_0px_#000] active:translate-x-[1px] active:translate-y-[1px] transition-colors select-none touch-manipulation whitespace-nowrap"
                title="Sign in to add this drill to your training week"
              >
                + Add to Week
              </Link>
            )}
          </div>
        </div>

        {/* Labels row: category + level + practiced */}
        <div className="flex flex-wrap items-center gap-1.5 mb-2">
          {onCategorySelect ? (
            <button
              type="button"
              onClick={() => onCategorySelect(challenge.skillCategory)}
              aria-pressed={activeCategory === challenge.skillCategory}
              className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold transition-colors border-2 border-black select-none cursor-pointer inline-block ${
                activeCategory === challenge.skillCategory
                  ? "bg-black text-accent hover:bg-neutral-800"
                  : "bg-white text-black hover:bg-neutral-100"
              }`}
              title={badgeTitle}
            >
              {categoryLabel}
            </button>
          ) : (
            <Link
              href={filterHref}
              className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold transition-colors border-2 border-black select-none cursor-pointer inline-block ${
                activeCategory === challenge.skillCategory
                  ? "bg-black text-accent hover:bg-neutral-800"
                  : "bg-white text-black hover:bg-neutral-100"
              }`}
              title={badgeTitle}
            >
              {categoryLabel}
            </Link>
          )}

          <span
            data-testid={`drill-skill-level-${challenge.id}`}
            className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-white text-black border-2 border-black select-none tabular-nums"
          >
            {skillLevelLabel}
          </span>

          {completed && (
            <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-accent text-black border-2 border-black">
              Practiced ✓
            </span>
          )}
        </div>

        <p className="text-xs text-neutral-600 leading-snug line-clamp-2 mb-2.5">
          {challenge.description}
        </p>

        {(customGoalDescription || targetBenchmark != null) && (
          <div className="flex flex-wrap items-center gap-1.5 px-2.5 py-1 rounded-xl bg-lime-100 border border-lime-600/40 text-xs text-lime-950 mb-2.5 font-bold">
            <span className="text-[11px] font-bold bg-lime-300 px-1.5 py-0.5 rounded border border-lime-700 shrink-0">
              {targetBenchmark != null ? "Target" : "Goal"}
            </span>
            {currentUserId && !groupId && challenge.participantFormat !== "group" && !customGoalDescription ? (
              renderEditableBenchmark()
            ) : (
              <span className="truncate">
                {targetBenchmark != null && customGoalDescription
                  ? `${formatTargetDisplay({ trackingFormat: challenge.trackingFormat, target: targetBenchmark, scoreUnit: challenge.scoreUnit })} · ${customGoalDescription}`
                  : targetBenchmark != null
                  ? formatTargetDisplay({ trackingFormat: challenge.trackingFormat, target: targetBenchmark, scoreUnit: challenge.scoreUnit })
                  : customGoalDescription}
              </span>
            )}
          </div>
        )}

        {/* Personal best row */}
        <div className="rounded-xl border-2 border-black bg-white px-3 py-1.5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <PickleballMedal
              rank={1}
              size={20}
              decorative
              className={`shrink-0 ${currentPB !== null && currentPB !== undefined ? "" : "grayscale opacity-40"}`}
            />
            <span className="text-xs font-medium text-neutral-600 shrink-0">PB:</span>
            <span className="font-display text-sm font-black uppercase text-black truncate">
              {currentPB !== null && currentPB !== undefined
                ? formatMetricDisplay({
                    trackingFormat: challenge.trackingFormat,
                    metricValue: currentPB,
                    scoreUnit: challenge.scoreUnit,
                  })
                : "No attempts yet"}
            </span>
          </div>
          <Link
            href={`/training/drills/${challenge.id}${groupId ? `?group=${groupId}` : ""}`}
            aria-label={`Open ${challenge.title} drill page`}
            title="Open drill page"
            className="shrink-0 inline-flex items-center gap-1.5 text-xs font-bold text-black hover:opacity-75"
          >
            {recentResults.length > 0 && (
              <span className="inline-flex items-center justify-center min-w-[20px] h-[20px] px-1 rounded-full bg-black text-white text-[11px] font-black leading-none">
                {recentResults.length}
              </span>
            )}
            <ExternalLinkIcon className="w-3.5 h-3.5 text-black" />
          </Link>
        </div>
      </div>

      {(currentUserId || groupId) && (
        <div className="mt-2.5">
          {onOpenPopout ? (
            <Button
              type="button"
              variant="primary"
              size="sm"
              onClick={onOpenPopout}
              className="w-full min-h-[40px] text-sm font-bold shadow-[2px_2px_0px_0px_#000] touch-manipulation"
            >
              + Log Attempt
            </Button>
          ) : (
            <InlineResultLogger
              challenge={challenge}
              groupId={groupId}
              planItemId={planItemId}
              rosterPlayers={rosterPlayers}
              currentUserId={currentUserId}
              lastResult={lastResult}
              personalBest={currentPB}
              hideToggleButton={false}
              triggerLabel="+ Log Attempt"
              triggerVariant="volt"
              onResultSaved={() => {
                if (!groupId && challenge.participantFormat !== "group") {
                  setInPersonalPlan(true);
                }
              }}
            />
          )}
        </div>
      )}
    </div>
  );
}
