"use client";

import React, { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { addDrillToPersonalPlanAction, removeDrillFromPersonalPlanAction } from "@/app/actions/training";
import type { ChallengeTemplateRecord, TrainingResultRecord } from "@/lib/domain/types";
import {
  didHitTarget,
  formatCompactAttemptValue,
  getSafeYouTubeUrl,
  splitMetricParts,
} from "@/lib/domain/training-calculator";
import { formatDrillSkillLevelLabel } from "@/lib/domain/drill-skill-levels";
import type { LastResultSummary } from "@/lib/domain/training-history";
import { InlineResultLogger, type RosterPlayerOption } from "@/components/training/inline-result-logger";
import {
  EditableTargetBenchmark,
  StatMetricValue,
} from "@/components/training/editable-target-benchmark";
import { Button } from "@/components/ui/button";
import { ArrowUpRightIcon, ChevronDownIcon, PlayIcon } from "@/components/ui/icons";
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
  /** Total logged attempts for this drill (used in "All (N) ↗" when recentResults is capped). */
  readonly totalAttemptCount?: number;
  /** When set, the category label filters in place instead of navigating. */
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
  activeCategory,
  isInPersonalPlan = false,
  lastResult = null,
  recentResults = [],
  totalAttemptCount,
  onCategorySelect,
  onOpenPopout,
}: ChallengeCardProps) {
  const router = useRouter();
  const currentPB = personalBest;
  const [prevIsInPersonalPlan, setPrevIsInPersonalPlan] = useState(isInPersonalPlan);
  const [inPersonalPlan, setInPersonalPlan] = useState(isInPersonalPlan);
  if (isInPersonalPlan !== prevIsInPersonalPlan) {
    setPrevIsInPersonalPlan(isInPersonalPlan);
    setInPersonalPlan(isInPersonalPlan);
  }
  const [prevPropTarget, setPrevPropTarget] = useState(targetBenchmark);
  const [localTarget, setLocalTarget] = useState<number | null | undefined>(targetBenchmark);
  if (targetBenchmark !== prevPropTarget) {
    setPrevPropTarget(targetBenchmark);
    setLocalTarget(targetBenchmark);
  }

  const [isAdding, startAddTransition] = useTransition();
  const [pendingAction, setPendingAction] = useState<"adding" | "removing" | null>(null);
  const [planFeedback, setPlanFeedback] = useState<string | null>(null);
  const [instructionsOpen, setInstructionsOpen] = useState(false);

  const categoryLabel = categoryLabels[challenge.skillCategory] ?? challenge.skillCategory;
  const skillLevelLabel = formatDrillSkillLevelLabel(challenge.skillLevels);
  const badgeTitle =
    activeCategory === challenge.skillCategory ? "Clear category filter" : `Filter by ${categoryLabel}`;

  const drillHref = `/training/drills/${challenge.id}${groupId ? `?group=${groupId}` : ""}`;
  const filterHref =
    activeCategory === challenge.skillCategory
      ? groupId
        ? `/training?group=${groupId}`
        : "/training"
      : groupId
      ? `/training?group=${groupId}&category=${challenge.skillCategory}`
      : `/training?category=${challenge.skillCategory}`;

  const effectiveTarget = localTarget ?? challenge.defaultTargetGoal ?? null;
  const canEditTarget = Boolean(
    currentUserId && !groupId && challenge.participantFormat !== "group" && !customGoalDescription,
  );
  const targetParts =
    effectiveTarget != null
      ? splitMetricParts({
          trackingFormat: challenge.trackingFormat,
          metricValue: effectiveTarget,
          scoreUnit: challenge.scoreUnit,
        })
      : null;
  const bestParts =
    currentPB != null
      ? splitMetricParts({
          trackingFormat: challenge.trackingFormat,
          metricValue: currentPB,
          scoreUnit: challenge.scoreUnit,
        })
      : null;

  const visibleRecent = recentResults.slice(0, 3);
  const attemptCount = totalAttemptCount ?? recentResults.length;
  const watchUrl = getSafeYouTubeUrl(challenge.videoUrl);

  const handleCardClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!onOpenPopout) return;
    const target = e.target as HTMLElement | null;
    if (target?.closest("button, a, input, select, textarea, form")) {
      return;
    }
    onOpenPopout();
  };

  return (
    <div
      data-testid={`challenge-card-${challenge.id}`}
      onClick={handleCardClick}
      className={`bg-surface border-2 border-black rounded-2xl p-4 sm:p-5 flex flex-col justify-between overflow-hidden max-w-full ${
        onOpenPopout ? "cursor-pointer hover:bg-white transition-colors" : ""
      }`}
    >
      <div>
        {/* Top row: Drill title on left + Add to Week pill anchored top-right */}
        <div className="flex items-start justify-between gap-2.5">
          <h3 className="min-w-0 flex-1 font-display text-xl sm:text-2xl font-black uppercase tracking-tight text-black leading-[1.05]">
            <Link href={drillHref} className="hover:underline focus:underline">
              {challenge.title}
            </Link>
          </h3>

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
                className={`px-3.5 py-1.5 rounded-full border-2 border-black text-xs font-bold shadow-[2px_2px_0px_0px_#000] select-none touch-manipulation transition-colors cursor-pointer whitespace-nowrap active:translate-x-[1px] active:translate-y-[1px] ${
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
                className="px-3.5 py-1.5 rounded-full border-2 border-black bg-white hover:bg-neutral-100 text-black text-xs font-bold shadow-[2px_2px_0px_0px_#000] active:translate-x-[1px] active:translate-y-[1px] transition-colors select-none touch-manipulation whitespace-nowrap"
                title="Sign in to add this drill to your training week"
              >
                + Add to Week
              </Link>
            )}
          </div>
        </div>

        {/* Metadata line: Category • Skill Level */}
        <div className="flex flex-wrap items-center gap-1.5 mt-1 mb-3 text-xs sm:text-[13px] font-bold text-neutral-600">
          {onCategorySelect ? (
            <button
              type="button"
              onClick={() => onCategorySelect(challenge.skillCategory)}
              aria-pressed={activeCategory === challenge.skillCategory}
              title={badgeTitle}
              className={`cursor-pointer select-none transition-colors hover:text-black hover:underline underline-offset-2 ${
                activeCategory === challenge.skillCategory ? "text-black underline" : "text-neutral-600"
              }`}
            >
              {categoryLabel}
            </button>
          ) : (
            <Link
              href={filterHref}
              title={badgeTitle}
              className={`select-none transition-colors hover:text-black hover:underline underline-offset-2 ${
                activeCategory === challenge.skillCategory ? "text-black underline" : "text-neutral-600"
              }`}
            >
              {categoryLabel}
            </Link>
          )}
          <span aria-hidden="true" className="text-neutral-500">
            •
          </span>
          <span data-testid={`drill-skill-level-${challenge.id}`} className="tabular-nums">
            {skillLevelLabel}
          </span>
        </div>

        {/* Unified Target | Best (+ Recent) stats box */}
        <div className="rounded-2xl border-2 border-black overflow-hidden bg-white">
          <div className="grid grid-cols-2 divide-x-2 divide-black">
            {/* Target cell */}
            <div className="bg-accent/25 px-3 py-2.5 flex flex-col justify-center min-w-0">
              {canEditTarget ? (
                <EditableTargetBenchmark
                  challengeId={challenge.id}
                  challengeTitle={challenge.title}
                  trackingFormat={challenge.trackingFormat}
                  scoreUnit={challenge.scoreUnit}
                  targetBenchmark={localTarget}
                  defaultTargetGoal={challenge.defaultTargetGoal}
                  canEdit={true}
                  variant="card"
                  onUpdated={(next) => {
                    setLocalTarget(next);
                    setInPersonalPlan(true);
                  }}
                />
              ) : customGoalDescription && !targetParts ? (
                <div className="min-w-0">
                  <span className="block text-xs font-bold text-black leading-tight">Goal</span>
                  <span className="mt-1 block text-xs font-bold text-black line-clamp-2">
                    {customGoalDescription}
                  </span>
                </div>
              ) : (
                <div className="min-w-0">
                  <EditableTargetBenchmark
                    challengeId={challenge.id}
                    challengeTitle={challenge.title}
                    trackingFormat={challenge.trackingFormat}
                    scoreUnit={challenge.scoreUnit}
                    targetBenchmark={localTarget}
                    defaultTargetGoal={challenge.defaultTargetGoal}
                    canEdit={false}
                    variant="card"
                  />
                  {customGoalDescription && (
                    <span className="mt-0.5 block text-[11px] font-bold text-neutral-700 truncate">
                      {customGoalDescription}
                    </span>
                  )}
                </div>
              )}
            </div>

            {/* Best cell */}
            <div className="bg-white px-3 py-2.5 flex items-center gap-2.5 min-w-0">
              <PickleballMedal
                rank={1}
                size={28}
                decorative
                className={`shrink-0 ${currentPB != null ? "" : "grayscale opacity-40"}`}
              />
              <div className="min-w-0 flex-1">
                <span className="block text-xs font-bold text-neutral-600 leading-tight">Best</span>
                {bestParts ? (
                  <StatMetricValue
                    value={bestParts.value}
                    unit={bestParts.unit}
                    unitClassName="text-neutral-600"
                  />
                ) : (
                  <span
                    className="mt-1 block font-display text-2xl font-black text-neutral-500 leading-none"
                    aria-label="No attempts yet"
                  >
                    —
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Recent attempts strip (only shown once at least one attempt exists) */}
          {visibleRecent.length > 0 && (
            <div className="border-t-2 border-black px-3 py-2 bg-white flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 min-w-0 flex-wrap">
                <span className="text-xs font-bold text-neutral-600 mr-0.5 shrink-0">Recent</span>
                {visibleRecent.map((r) => {
                  const hitTarget = didHitTarget(
                    r.metricValue,
                    effectiveTarget,
                    challenge.higherIsBetter,
                  );
                  const chipValue = formatCompactAttemptValue({
                    trackingFormat: challenge.trackingFormat,
                    metricValue: r.metricValue,
                    scorePrimary: r.scorePrimary,
                  });
                  return (
                    <span
                      key={r.id}
                      data-target-hit={hitTarget ? "true" : "false"}
                      title={hitTarget ? `${chipValue} — Target hit` : chipValue}
                      className={`inline-flex items-center justify-center px-2.5 py-0.5 rounded-lg border-2 border-black text-xs tabular-nums leading-tight ${
                        hitTarget
                          ? "bg-accent text-black font-black"
                          : "bg-white text-black font-bold"
                      }`}
                    >
                      {chipValue}
                    </span>
                  );
                })}
              </div>

              <Link
                href={drillHref}
                aria-label={`Open ${challenge.title} drill page`}
                title="Open drill page"
                className="shrink-0 inline-flex items-center gap-1 text-xs font-extrabold text-black hover:underline whitespace-nowrap"
              >
                <span>All ({attemptCount})</span>
                <ArrowUpRightIcon className="w-3.5 h-3.5 text-black" />
              </Link>
            </div>
          )}
        </div>

        {/* About this drill disclosure + optional YouTube Watch button */}
        <div className="mt-3">
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              aria-expanded={instructionsOpen}
              onClick={() => setInstructionsOpen((prev) => !prev)}
              className="inline-flex items-center gap-1.5 min-h-[36px] text-sm font-extrabold text-black hover:opacity-75 cursor-pointer select-none touch-manipulation"
            >
              <span>About this drill</span>
              <ChevronDownIcon
                className={`w-4 h-4 transition-transform ${instructionsOpen ? "rotate-180" : ""}`}
              />
            </button>

            {watchUrl && (
              <a
                href={watchUrl}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={`Watch ${challenge.title} on YouTube`}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full border-2 border-black bg-white hover:bg-neutral-100 text-black text-xs font-extrabold shadow-[2px_2px_0px_0px_#000] active:translate-x-[1px] active:translate-y-[1px] transition-colors select-none touch-manipulation whitespace-nowrap"
              >
                <PlayIcon className="w-3 h-3 text-black" />
                <span>Watch</span>
              </a>
            )}
          </div>

          {instructionsOpen && (
            <div className="mt-1.5 text-xs text-neutral-700 leading-relaxed space-y-1">
              <p>{challenge.instructions}</p>
              {challenge.recommendedDurationMinutes ? (
                <p className="font-bold text-neutral-600">
                  Recommended: {challenge.recommendedDurationMinutes} min
                </p>
              ) : null}
            </div>
          )}
        </div>
      </div>

      {(currentUserId || groupId) && (
        <div className="mt-3">
          {onOpenPopout ? (
            <Button
              type="button"
              variant="primary"
              size="md"
              onClick={onOpenPopout}
              className="w-full touch-manipulation"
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
