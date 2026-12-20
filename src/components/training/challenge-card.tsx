"use client";

import React, { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { addDrillToPersonalPlanAction, removeDrillFromPersonalPlanAction } from "@/app/actions/training";
import type { ChallengeTemplateRecord, TrainingResultRecord } from "@/lib/domain/types";
import { formatMetricDisplay, formatTargetDisplay } from "@/lib/domain/training-calculator";
import { formatDrillSkillLevelLabel } from "@/lib/domain/drill-skill-levels";
import { formatLastResultValue, type LastResultSummary } from "@/lib/domain/training-history";
import { InlineResultLogger, type RosterPlayerOption } from "@/components/training/inline-result-logger";
import { EditableTargetBenchmark } from "@/components/training/editable-target-benchmark";
import { ChevronDownIcon, ExternalLinkIcon } from "@/components/ui/icons";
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
  const [instructionsOpen, setInstructionsOpen] = useState(false);
  const [recentOpen, setRecentOpen] = useState(true);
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

  const visibleRecent = recentResults.slice(0, 2);

  return (
    <div
      data-testid={`challenge-card-${challenge.id}`}
      onClick={handleCardClick}
      className={`bg-[#FFFDF7] border-2 border-black rounded-2xl p-4 sm:p-5 flex flex-col justify-between overflow-hidden max-w-full ${
        onOpenPopout ? "cursor-pointer hover:bg-white transition-colors" : ""
      }`}
    >
      <div>
        {/* Top row: Challenge title on left + Add to Week always anchored top-right */}
        <div className="flex items-start justify-between gap-3 mb-2">
          <h3 className="min-w-0 flex-1 font-display text-2xl font-black uppercase tracking-tight text-black leading-tight">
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
                className="px-3 py-1 rounded-full text-xs font-bold bg-neutral-100 text-neutral-600 border-2 border-neutral-300 select-none cursor-default whitespace-nowrap"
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
                    : "bg-[#ccff00] hover:bg-[#b8eb00] text-black"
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

        {/* Labels row: category + level + practiced */}
        <div className="flex flex-wrap items-center gap-1.5 mb-2.5">
          {onCategorySelect ? (
            <button
              type="button"
              onClick={() => onCategorySelect(challenge.skillCategory)}
              aria-pressed={activeCategory === challenge.skillCategory}
              className={`px-3 py-1 rounded-full text-xs font-bold transition-colors border-2 border-black select-none cursor-pointer inline-block ${
                activeCategory === challenge.skillCategory
                  ? "bg-black text-[#ccff00] hover:bg-neutral-800"
                  : "bg-white text-black hover:bg-neutral-100"
              }`}
              title={badgeTitle}
            >
              {categoryLabel}
            </button>
          ) : (
            <Link
              href={filterHref}
              className={`px-3 py-1 rounded-full text-xs font-bold transition-colors border-2 border-black select-none cursor-pointer inline-block ${
                activeCategory === challenge.skillCategory
                  ? "bg-black text-[#ccff00] hover:bg-neutral-800"
                  : "bg-white text-black hover:bg-neutral-100"
              }`}
              title={badgeTitle}
            >
              {categoryLabel}
            </Link>
          )}

          <span
            data-testid={`drill-skill-level-${challenge.id}`}
            className="px-2.5 py-1 rounded-full text-xs font-bold bg-white text-black border-2 border-black select-none tabular-nums"
          >
            {skillLevelLabel}
          </span>

          {completed && (
            <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-[#ccff00] text-black border-2 border-black">
              Practiced ✓
            </span>
          )}
        </div>

        <p className="text-xs sm:text-sm text-neutral-600 leading-snug mb-3">
          {challenge.description}
        </p>

        {(customGoalDescription || targetBenchmark != null) && (
          <div className="flex flex-wrap items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-lime-100 border border-lime-600/40 text-xs text-lime-950 mb-3 font-bold">
            <span className="text-xs font-bold bg-lime-300 px-1.5 py-0.5 rounded border border-lime-700 shrink-0">
              {targetBenchmark != null ? "Target" : "Goal"}
            </span>
            {currentUserId && !groupId && challenge.participantFormat !== "group" && !customGoalDescription ? (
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

        {/* Personal best box */}
        <div className="rounded-2xl border-2 border-black bg-white px-3.5 py-2.5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <PickleballMedal
              rank={1}
              size={24}
              decorative
              className={`shrink-0 ${currentPB !== null && currentPB !== undefined ? "" : "grayscale opacity-40"}`}
            />
            <span className="text-xs sm:text-sm font-medium text-neutral-600 shrink-0">Personal Best:</span>
            <span className="font-display text-sm sm:text-base font-black uppercase text-black truncate">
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
            <ExternalLinkIcon className="w-4 h-4 text-black" />
          </Link>
        </div>

        {/* Recent Attempts */}
        {visibleRecent.length > 0 && (
          <div className="mt-3 pt-3 border-t-2 border-dashed border-black/15 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-neutral-500">
                Recent Attempts
              </span>
              <button
                type="button"
                onClick={() => setRecentOpen((prev) => !prev)}
                className="text-xs font-bold text-black underline underline-offset-2 cursor-pointer"
              >
                {recentOpen ? "Hide" : "Show"}
              </button>
            </div>
            {recentOpen && (
              <div className="space-y-1.5">
                {visibleRecent.map((r) => {
                  const formatted = formatLastResultValue(challenge, {
                    scorePrimary: r.scorePrimary,
                    scoreSecondary: r.scoreSecondary ?? null,
                    metricValue: r.metricValue,
                  });
                  const dateObj = r.recordedAt instanceof Date ? r.recordedAt : new Date(r.recordedAt);
                  const dateStr = dateObj.toLocaleDateString("en-US", {
                    month: "2-digit",
                    day: "2-digit",
                    year: "numeric",
                  });
                  const partner = (r.participants ?? []).find((p) => p.role === "partner");
                  const partnerLabel = partner
                    ? partner.playerUsername
                      ? `@${partner.playerUsername}`
                      : partner.playerName ?? "Partner"
                    : challenge.participantFormat === "partner"
                    ? "Solo or unrostered"
                    : null;

                  return (
                    <div
                      key={r.id}
                      className="rounded-xl bg-neutral-100/90 px-3 py-2 flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-black truncate">
                          {formatted}
                          {partnerLabel && (
                            <span className="font-medium text-neutral-500"> · {partnerLabel}</span>
                          )}
                        </div>
                        {r.notes && (
                          <p className="text-[11px] text-neutral-600 truncate mt-0.5">{r.notes}</p>
                        )}
                      </div>
                      <span className="text-[11px] font-medium text-neutral-500 tabular-nums shrink-0">
                        {dateStr}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* About this drill */}
        <div className="mt-3 pt-2 border-t border-black/10">
          <button
            type="button"
            aria-expanded={instructionsOpen}
            onClick={() => setInstructionsOpen((prev) => !prev)}
            className="w-full min-h-10 flex items-center justify-between gap-1.5 text-sm font-bold text-black hover:opacity-80 cursor-pointer touch-manipulation select-none"
          >
            <span>About this drill</span>
            <ChevronDownIcon
              className={`w-4 h-4 transition-transform ${instructionsOpen ? "rotate-180" : ""}`}
            />
          </button>
          {instructionsOpen && (
            <div className="mt-1 pb-1 text-xs text-neutral-700 space-y-2">
              <p className="leading-relaxed">{challenge.instructions}</p>
              {(targetBenchmark != null || challenge.defaultTargetGoal != null || (currentUserId && !groupId && challenge.participantFormat !== "group")) && (
                <div>
                  <span className="font-bold text-xs text-neutral-600 block mb-1">Target Benchmark</span>
                  {currentUserId && !groupId && challenge.participantFormat !== "group" ? (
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
                  ) : (
                    <p className="font-bold text-black">
                      {formatTargetDisplay({
                        trackingFormat: challenge.trackingFormat,
                        target: (targetBenchmark ?? challenge.defaultTargetGoal)!,
                        scoreUnit: challenge.scoreUnit,
                      })}
                    </p>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {(currentUserId || groupId) && (
        <div className="mt-3">
          <InlineResultLogger
            challenge={challenge}
            groupId={groupId}
            planItemId={planItemId}
            rosterPlayers={rosterPlayers}
            currentUserId={currentUserId}
            lastResult={lastResult}
            hideToggleButton={false}
            triggerLabel="+ Log Attempt"
            triggerVariant="volt"
            onResultSaved={() => {
              if (!groupId && challenge.participantFormat !== "group") {
                setInPersonalPlan(true);
              }
            }}
          />
        </div>
      )}
    </div>
  );
}
