"use client";

import React, { useState } from "react";
import Link from "next/link";
import { PickleballMedal } from "@/components/training/pickleball-medal";
import { InlineResultLogger, type RosterPlayerOption } from "@/components/training/inline-result-logger";
import { EditableAttemptRow } from "@/components/training/drill-history-client";
import type {
  ChallengeTemplateRecord,
  PersonalTrainingPlanRecord,
  PersonalTrainingPlanItemRecord,
  TrainingResultRecord,
} from "@/lib/domain/types";

export interface PastPlanSummary {
  readonly plan: PersonalTrainingPlanRecord;
  readonly items: readonly PersonalTrainingPlanItemRecord[];
  readonly completedChallengeIds: readonly string[];
}

export interface DayActivityAttempt {
  readonly result: TrainingResultRecord;
  readonly challenge?: ChallengeTemplateRecord;
  readonly isPersonalBest: boolean;
  readonly podiumRank?: 1 | 2 | 3;
  readonly scoreFormatted: string;
}

export interface DayActivity {
  readonly dateStr: string; // YYYY-MM-DD
  readonly date: Date;
  readonly attempts: readonly DayActivityAttempt[];
}

interface TrainingCalendarDayInspectorProps {
  readonly selectedDateStr: string;
  readonly selectedDateLabel: string;
  readonly todayStr: string;
  readonly selectedActivity?: DayActivity;
  readonly selectedWeekPlan: PastPlanSummary | null;
  readonly challenges: readonly ChallengeTemplateRecord[];
  readonly challengeMap: ReadonlyMap<string, ChallengeTemplateRecord>;
  readonly rosterPlayers: readonly RosterPlayerOption[];
  readonly currentAccountId: string | null;
  readonly selectId: string;
  readonly testId?: string;
}

export function TrainingCalendarDayInspector({
  selectedDateStr,
  selectedDateLabel,
  todayStr,
  selectedActivity,
  selectedWeekPlan,
  challenges,
  challengeMap,
  rosterPlayers,
  currentAccountId,
  selectId,
  testId = "calendar-day-inspector",
}: TrainingCalendarDayInspectorProps) {
  const [isLoggingForDate, setIsLoggingForDate] = useState(false);
  const [logChallengeId, setLogChallengeId] = useState<string>(() => challenges[0]?.id ?? "");

  const handleToggleLogging = () => {
    if (!logChallengeId && challenges[0]) {
      setLogChallengeId(challenges[0].id);
    }
    setIsLoggingForDate((prev) => !prev);
  };

  return (
    <div data-testid={testId} className="pt-3 border-t border-black/10 space-y-3">
      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-display text-lg sm:text-xl font-black uppercase text-black leading-tight min-w-0">
            {selectedDateLabel}
          </h3>

          {selectedDateStr <= todayStr && challenges.length > 0 && (
            <button
              type="button"
              onClick={handleToggleLogging}
              className="shrink-0 min-h-[36px] px-4 py-1.5 rounded-full bg-accent hover:bg-accent-hover text-black border-2 border-black text-xs font-bold shadow-[2px_2px_0px_0px_#000] active:translate-x-[1px] active:translate-y-[1px] cursor-pointer touch-manipulation select-none"
            >
              {isLoggingForDate ? "Close Logger" : "+ Log Drill"}
            </button>
          )}
        </div>

        {selectedWeekPlan && (
          <div>
            <Link
              href={`/training?year=${selectedWeekPlan.plan.year}&week=${selectedWeekPlan.plan.weekNumber}`}
              className="text-xs font-bold text-black hover:underline inline-flex items-center gap-1"
            >
              <span className="underline underline-offset-2">
                Training Week ({selectedWeekPlan.completedChallengeIds.length}/{selectedWeekPlan.items.length} drills)
              </span>
              <span>→</span>
            </Link>
          </div>
        )}
      </div>

      {isLoggingForDate && selectedDateStr <= todayStr && challenges.length > 0 && (
        <div className="p-3 rounded-xl bg-surface border-2 border-black space-y-2.5">
          <div>
            <label htmlFor={selectId} className="block text-xs font-bold text-neutral-600 mb-1">
              Select Drill for {selectedDateLabel}
            </label>
            <select
              id={selectId}
              value={logChallengeId}
              onChange={(e) => setLogChallengeId(e.target.value)}
              className="w-full h-10 px-3 text-xs font-bold rounded-xl border-2 border-black bg-white focus:outline-none focus:ring-2 focus:ring-inset focus:ring-black/20"
            >
              {challenges.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.title}
                </option>
              ))}
            </select>
          </div>
          {(() => {
            const selectedChallenge = challengeMap.get(logChallengeId) ?? challenges[0];
            if (!selectedChallenge) return null;
            return (
              <InlineResultLogger
                key={`${selectedChallenge.id}-${selectedDateStr}`}
                challenge={selectedChallenge}
                rosterPlayers={rosterPlayers}
                initialOpen={true}
                initialDateStr={selectedDateStr}
                hideToggleButton={true}
                hideCloseButton={true}
                onResultSaved={() => setIsLoggingForDate(false)}
              />
            );
          })()}
        </div>
      )}

      {selectedActivity && selectedActivity.attempts.length > 0 ? (
        <div className="space-y-2">
          {selectedActivity.attempts.map(({ result, challenge, isPersonalBest, podiumRank, scoreFormatted }) => {
            const timeStr = new Date(result.recordedAt).toLocaleTimeString("en-US", {
              hour: "numeric",
              minute: "2-digit",
            });

            const partners = (result.participants ?? [])
              .filter((p) => p.role === "partner" && p.playerName)
              .map((p) => p.playerName!);

            const canEdit = Boolean(
              challenge && (!currentAccountId || result.accountId === currentAccountId),
            );

            const medalRank = podiumRank ?? (isPersonalBest ? 1 : undefined);

            const summaryBody = (
              <div className="space-y-0.5 min-w-0">
                <div className="flex items-center gap-1.5 flex-wrap">
                  {challenge ? (
                    <Link
                      href={`/training/drills/${challenge.id}`}
                      className="text-sm font-bold text-black hover:underline truncate"
                    >
                      {challenge.title}
                    </Link>
                  ) : (
                    <span className="text-sm font-bold text-black">Practice Drill</span>
                  )}
                  {medalRank && <PickleballMedal rank={medalRank} size={22} />}
                </div>
                <p className="text-xs text-neutral-600">
                  <span className="font-bold text-black">{scoreFormatted}</span>
                  {" · "}
                  <span className="tabular-nums">{timeStr}</span>
                  {partners.length > 0 ? ` · with ${partners.join(", ")}` : ""}
                </p>
                {result.notes && (
                  <p className="text-xs text-neutral-500 italic">
                    &ldquo;{result.notes}&rdquo;
                  </p>
                )}
              </div>
            );

            return (
              <div
                key={result.id}
                className="rounded-2xl bg-white border-2 border-black px-3.5 py-2.5"
              >
                {canEdit && challenge ? (
                  <EditableAttemptRow
                    resultId={result.id}
                    challenge={challenge}
                    groupId={result.groupId ?? null}
                    initialScorePrimary={result.scorePrimary}
                    initialScoreSecondary={result.scoreSecondary}
                    initialNotes={result.notes}
                    initialRecordedAt={result.recordedAt}
                    attemptLabel={`${scoreFormatted} on ${selectedDateLabel}`}
                    canEdit={true}
                    isPartnerAttempt={Boolean(
                      currentAccountId &&
                        result.accountId !== currentAccountId &&
                        (result.participants ?? []).some(
                          (p) => p.accountId === currentAccountId && p.status === "accepted",
                        ),
                    )}
                  >
                    {summaryBody}
                  </EditableAttemptRow>
                ) : (
                  summaryBody
                )}
              </div>
            );
          })}
        </div>
      ) : (
        <p className="text-xs sm:text-sm font-medium text-neutral-600 py-3 text-center">
          No training drills logged on {selectedDateLabel}.
        </p>
      )}
    </div>
  );
}
