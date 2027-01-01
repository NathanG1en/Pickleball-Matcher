"use client";

import React, { useState } from "react";
import Link from "next/link";
import { BottomSheet } from "@/components/ui/bottom-sheet";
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
  readonly challenges: readonly ChallengeTemplateRecord[];
  readonly challengeMap: ReadonlyMap<string, ChallengeTemplateRecord>;
  readonly rosterPlayers: readonly RosterPlayerOption[];
  readonly currentAccountId: string | null;
  readonly selectId: string;
  readonly testId?: string;
  /** Render the drill logger inline instead of opening a nested BottomSheet (e.g. inside TrainingCalendarModal). */
  readonly inlineLogger?: boolean;
}

export function TrainingCalendarDayInspector({
  selectedDateStr,
  selectedDateLabel,
  todayStr,
  selectedActivity,
  challenges,
  challengeMap,
  rosterPlayers,
  currentAccountId,
  selectId,
  testId = "calendar-day-inspector",
  inlineLogger = false,
}: TrainingCalendarDayInspectorProps) {
  const [isLoggingForDate, setIsLoggingForDate] = useState(false);
  const [logChallengeId, setLogChallengeId] = useState<string>(() => challenges[0]?.id ?? "");

  const handleOpenLogging = () => {
    if (!logChallengeId && challenges[0]) {
      setLogChallengeId(challenges[0].id);
    }
    setIsLoggingForDate(true);
  };

  const selectedChallenge = challengeMap.get(logChallengeId) ?? challenges[0] ?? null;

  const loggerFields = selectedChallenge ? (
    <>
      <div>
        <label htmlFor={selectId} className="block text-xs font-bold text-neutral-600 mb-1">
          Select Drill
        </label>
        <select
          id={selectId}
          value={selectedChallenge.id}
          onChange={(e) => setLogChallengeId(e.target.value)}
          className="w-full min-h-11 px-3 text-base font-bold rounded-xl border-2 border-black bg-white text-black focus:outline-none focus:ring-2 focus:ring-inset focus:ring-black/20"
        >
          {challenges.map((c) => (
            <option key={c.id} value={c.id}>
              {c.title}
            </option>
          ))}
        </select>
      </div>

      <InlineResultLogger
        key={`${selectedChallenge.id}-${selectedDateStr}`}
        challenge={selectedChallenge}
        rosterPlayers={rosterPlayers}
        currentUserId={currentAccountId}
        initialOpen={true}
        initialDateStr={selectedDateStr}
        hideToggleButton={true}
        hideCloseButton={true}
        drawerMode={true}
        onResultSaved={() => setIsLoggingForDate(false)}
      />
    </>
  ) : null;

  return (
    <div data-testid={testId} className="pt-3 border-t border-black/10 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h3 className="font-display text-lg sm:text-xl font-black uppercase text-black leading-tight min-w-0">
          {selectedDateLabel}
        </h3>

        {selectedDateStr <= todayStr && challenges.length > 0 && (
          <button
            type="button"
            onClick={() => {
              if (inlineLogger && isLoggingForDate) {
                setIsLoggingForDate(false);
              } else {
                handleOpenLogging();
              }
            }}
            className="shrink-0 min-h-11 px-4 py-1.5 rounded-full bg-white hover:bg-neutral-100 text-black border-2 border-black text-xs font-bold shadow-[2px_2px_0px_0px_#000] active:translate-x-[1px] active:translate-y-[1px] cursor-pointer touch-manipulation select-none"
          >
            {inlineLogger && isLoggingForDate ? "Cancel" : "+ Log Drill"}
          </button>
        )}
      </div>

      {selectedDateStr <= todayStr && selectedChallenge && (
        inlineLogger ? (
          isLoggingForDate ? (
            <div
              data-testid="calendar-log-drill-sheet"
              className="rounded-2xl border-2 border-black bg-white p-4 space-y-4"
            >
              {loggerFields}
            </div>
          ) : null
        ) : (
          <BottomSheet
            isOpen={isLoggingForDate}
            onClose={() => setIsLoggingForDate(false)}
            ariaLabel={`Log drill for ${selectedDateLabel}`}
            dataTestId="calendar-log-drill-sheet"
            closeButtonAriaLabel="Close drill logger"
          >
            <div className="space-y-4">
              <div className="pr-12 space-y-0.5">
                <h2 className="font-display text-2xl font-black uppercase tracking-tight text-black leading-none">
                  Log Drill
                </h2>
                <p className="text-xs font-bold text-neutral-600">{selectedDateLabel}</p>
              </div>
              {loggerFields}
            </div>
          </BottomSheet>
        )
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

            const isAcceptedPartner = Boolean(
              currentAccountId &&
                result.accountId !== currentAccountId &&
                (result.participants ?? []).some(
                  (p) => p.accountId === currentAccountId && p.status === "accepted",
                ),
            );
            const canEdit = Boolean(
              challenge && (!currentAccountId || result.accountId === currentAccountId || isAcceptedPartner),
            );

            const medalRank = podiumRank ?? (isPersonalBest ? 1 : undefined);

            const summaryBody = (
              <div className="space-y-0.5 min-w-0">
                <div className="min-w-0">
                  {challenge ? (
                    <Link
                      href={`/training/drills/${challenge.id}`}
                      className="text-sm font-bold text-black hover:underline block truncate"
                    >
                      {challenge.title}
                    </Link>
                  ) : (
                    <span className="text-sm font-bold text-black block">Practice Drill</span>
                  )}
                </div>
                <p className="flex items-center gap-1.5 flex-wrap text-xs text-neutral-600">
                  {medalRank && <PickleballMedal rank={medalRank} size={20} className="shrink-0" />}
                  <span>
                    <span className="font-bold text-black">{scoreFormatted}</span>
                    {" · "}
                    <span className="tabular-nums">{timeStr}</span>
                    {partners.length > 0 ? ` · with ${partners.join(", ")}` : ""}
                  </span>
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
                    isPartnerAttempt={isAcceptedPartner}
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
