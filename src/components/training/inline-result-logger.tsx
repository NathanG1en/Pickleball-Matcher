"use client";

import React, { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { deleteTrainingResultAction, recordTrainingResultAction } from "@/app/actions/training";
import type { ChallengeTemplateRecord } from "@/lib/domain/types";
import { CheckIcon } from "@/components/ui/icons";
import type { LastResultSummary } from "@/lib/domain/training-history";

export interface RosterPlayerOption {
  readonly id: string;
  readonly name: string;
  readonly username?: string | null;
}

function getTodayDateStr(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

export interface InlineResultLoggerProps {
  readonly challenge: ChallengeTemplateRecord;
  readonly groupId?: string | null;
  readonly planItemId?: string | null;
  readonly rosterPlayers?: readonly RosterPlayerOption[];
  readonly currentUserId?: string | null;
  readonly onResultSaved?: (metricValue: number, isPersonalBest: boolean) => void;
  /** Called after a saved attempt is undone, with the drill's personal best after removal. */
  readonly onResultUndone?: (personalBest: number | null) => void;
  readonly initialOpen?: boolean;
  /** Optional YYYY-MM-DD initial date for logging past-date practice. */
  readonly initialDateStr?: string;
  /** The player's most recent result for this drill, shown beside the new entry and used to pre-fill it. */
  readonly lastResult?: LastResultSummary | null;
  readonly hideToggleButton?: boolean;
  readonly hideCloseButton?: boolean;
  readonly triggerLabel?: string;
  readonly triggerVariant?: "default" | "volt";
  readonly onClose?: () => void;
}

export function InlineResultLogger({
  challenge,
  groupId,
  planItemId,
  rosterPlayers = [],
  onResultSaved,
  onResultUndone,
  lastResult = null,
  initialOpen = false,
  initialDateStr,
  hideToggleButton = false,
  hideCloseButton = false,
  triggerLabel = "+ Record Attempt",
  triggerVariant = "default",
  onClose,
}: InlineResultLoggerProps) {
  const router = useRouter();
  const todayStr = getTodayDateStr();
  const [isOpen, setIsOpen] = useState(initialOpen);
  const [isPending, startTransition] = useTransition();
  const [isUndoing, startUndoTransition] = useTransition();
  const [lastSavedResultId, setLastSavedResultId] = useState<string | null>(null);
  const [scorePrimary, setScorePrimary] = useState<number>(() => {
    if (lastResult) return lastResult.scorePrimary;
    if (challenge.trackingFormat === "accuracy") return 15;
    if (challenge.trackingFormat === "timed") return 30;
    return 10;
  });
  const [scoreSecondary, setScoreSecondary] = useState<number>(() => {
    if (challenge.trackingFormat === "accuracy") return lastResult?.scoreSecondary ?? 20;
    return 0;
  });
  const [selectedPartnerId, setSelectedPartnerId] = useState<string>("");
  const [partnerScoreInput, setPartnerScoreInput] = useState<string>("0");
  const [partnerAttemptsInput, setPartnerAttemptsInput] = useState<string>("");
  const [practiceDate, setPracticeDate] = useState<string>(() => initialDateStr ?? todayStr);
  const [prevInitialDateStr, setPrevInitialDateStr] = useState(initialDateStr);
  if (initialDateStr !== prevInitialDateStr) {
    setPrevInitialDateStr(initialDateStr);
    if (initialDateStr) {
      setPracticeDate(initialDateStr);
    }
  }
  const [notes, setNotes] = useState("");
  const [feedback, setFeedback] = useState<{
    success: boolean;
    message: string;
    isPersonalBest?: boolean;
  } | null>(null);

  const selectedPartner = rosterPlayers.find((p) => p.id === selectedPartnerId);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    setLastSavedResultId(null);

    startTransition(async () => {
      const hasPartner = Boolean(selectedPartnerId);
      const partnerPrimaryVal = partnerScoreInput.trim() !== "" ? Number(partnerScoreInput) : 0;
      const hasPartnerAttempts =
        hasPartner &&
        challenge.trackingFormat === "accuracy" &&
        partnerAttemptsInput.trim() !== "";

      const payload = {
        challengeId: challenge.id,
        groupId: groupId ?? null,
        planItemId: planItemId ?? null,
        scorePrimary: Number(scorePrimary),
        scoreSecondary:
          challenge.trackingFormat === "accuracy" ? Number(scoreSecondary) : undefined,
        partnerScorePrimary: hasPartner ? partnerPrimaryVal : undefined,
        partnerScoreSecondary: hasPartnerAttempts
          ? Number(partnerAttemptsInput)
          : hasPartner && challenge.trackingFormat === "accuracy"
          ? Number(scoreSecondary)
          : undefined,
        completed: true,
        notes: notes.trim() ? notes.trim() : null,
        participantPlayerIds: selectedPartnerId ? [selectedPartnerId] : [],
        practiceDate: practiceDate || undefined,
      };

      const result = await recordTrainingResultAction(payload);
      if (result.ok) {
        setLastSavedResultId(result.data.resultId);
        setNotes("");
        setFeedback({
          success: true,
          message: `Attempt saved! (+${result.data.pointsEarned} pts)`,
          isPersonalBest: result.data.isPersonalBest,
        });
        router.refresh();
        if (onResultSaved) {
          onResultSaved(result.data.metricValue, result.data.isPersonalBest);
        }
      } else {
        setFeedback({
          success: false,
          message: result.error,
        });
      }
    });
  };

  const handleUndo = () => {
    const resultId = lastSavedResultId;
    if (!resultId) return;

    startUndoTransition(async () => {
      const result = await deleteTrainingResultAction({
        resultId,
        challengeId: challenge.id,
        groupId: groupId ?? null,
      });
      if (result.ok) {
        setLastSavedResultId(null);
        setFeedback({ success: true, message: "Attempt removed." });
        router.refresh();
        if (onResultUndone) {
          onResultUndone(result.data.personalBest);
        }
      } else {
        // Keep the result id so the player can retry the undo.
        setFeedback({ success: false, message: result.error });
      }
    });
  };

  const calculatedAccuracy =
    challenge.trackingFormat === "accuracy" && scoreSecondary > 0
      ? Math.round((Math.min(scorePrimary, scoreSecondary) / scoreSecondary) * 100)
      : null;

  if (hideToggleButton && !isOpen) {
    return null;
  }

  return (
    <div className={hideToggleButton ? "" : "mt-3 pt-3 border-t-2 border-black/10"}>
      {!isOpen && !hideToggleButton ? (
        <button
          type="button"
          onClick={() => setIsOpen(true)}
          className={`w-full min-h-[44px] py-2.5 px-4 rounded-2xl text-black border-2 border-black text-sm font-bold shadow-[2px_2px_0px_0px_#000] active:translate-x-[1px] active:translate-y-[1px] transition-colors cursor-pointer flex items-center justify-center gap-2 touch-manipulation select-none ${
            triggerVariant === "volt"
              ? "bg-[#ccff00] hover:bg-[#b8eb00]"
              : "bg-white hover:bg-[#ccff00] active:bg-[#ccff00]"
          }`}
        >
          <span>{triggerLabel}</span>
        </button>
      ) : isOpen ? (
        <form onSubmit={handleSubmit} className="p-3.5 sm:p-4 bg-white/95 rounded-2xl border-2 border-black space-y-3.5 overflow-hidden max-w-full">
          {!hideCloseButton && (
            <div className="flex items-center justify-end">
              <button
                type="button"
                onClick={() => {
                  setIsOpen(false);
                  setFeedback(null);
                  if (onClose) onClose();
                }}
                className="text-xs font-bold text-neutral-600 hover:text-black cursor-pointer px-3 py-1 rounded-lg bg-neutral-100 hover:bg-neutral-200 transition-colors touch-manipulation select-none"
              >
                Close
              </button>
            </div>
          )}

          {/* Stepper Inputs tailored to tracking format */}
          {challenge.trackingFormat === "accuracy" ? (
            <div className="grid grid-cols-2 gap-2 sm:gap-3">
              <div>
                <label htmlFor={`shots-in-${challenge.id}`} className="block text-xs font-bold text-neutral-600 mb-1">
                  Shots In
                </label>
                <div className="flex items-center">
                  <button
                    type="button"
                    onClick={() => setScorePrimary((p) => Math.max(0, p - 1))}
                    className="w-10 sm:w-11 h-11 rounded-l-xl bg-neutral-200 active:bg-neutral-300 font-black text-base border-2 border-r-0 border-black flex items-center justify-center cursor-pointer touch-manipulation select-none shrink-0"
                  >
                    -
                  </button>
                  <input
                    id={`shots-in-${challenge.id}`}
                    type="number"
                    inputMode="numeric"
                    pattern="[0-9]*"
                    min={0}
                    max={scoreSecondary}
                    value={scorePrimary}
                    onChange={(e) => setScorePrimary(Number(e.target.value))}
                    className="w-full min-w-0 h-11 text-center font-black text-base sm:text-lg border-y-2 border-black focus:outline-none focus:bg-[#FFFDF7]"
                  />
                  <button
                    type="button"
                    onClick={() => setScorePrimary((p) => Math.min(scoreSecondary, p + 1))}
                    className="w-10 sm:w-11 h-11 rounded-r-xl bg-neutral-200 active:bg-neutral-300 font-black text-base border-2 border-l-0 border-black flex items-center justify-center cursor-pointer touch-manipulation select-none shrink-0"
                  >
                    +
                  </button>
                </div>
              </div>

              <div>
                <label htmlFor={`total-shots-${challenge.id}`} className="block text-xs font-bold text-neutral-600 mb-1">
                  Total Attempts
                </label>
                <div className="flex items-center">
                  <button
                    type="button"
                    onClick={() => setScoreSecondary((s) => Math.max(1, s - 5))}
                    className="w-10 sm:w-11 h-11 rounded-l-xl bg-neutral-200 active:bg-neutral-300 font-black text-base border-2 border-r-0 border-black flex items-center justify-center cursor-pointer touch-manipulation select-none shrink-0"
                  >
                    -
                  </button>
                  <input
                    id={`total-shots-${challenge.id}`}
                    type="number"
                    inputMode="numeric"
                    pattern="[0-9]*"
                    min={1}
                    value={scoreSecondary}
                    onChange={(e) => setScoreSecondary(Number(e.target.value))}
                    className="w-full min-w-0 h-11 text-center font-black text-base sm:text-lg border-y-2 border-black focus:outline-none focus:bg-[#FFFDF7]"
                  />
                  <button
                    type="button"
                    onClick={() => setScoreSecondary((s) => s + 5)}
                    className="w-10 sm:w-11 h-11 rounded-r-xl bg-neutral-200 active:bg-neutral-300 font-black text-base border-2 border-l-0 border-black flex items-center justify-center cursor-pointer touch-manipulation select-none shrink-0"
                  >
                    +
                  </button>
                </div>
              </div>
            </div>
          ) : challenge.trackingFormat === "timed" ? (
            <div>
              <label htmlFor={`seconds-${challenge.id}`} className="block text-xs font-bold text-neutral-600 mb-1">
                Duration (Seconds)
              </label>
              <div className="flex items-center">
                <button
                  type="button"
                  onClick={() => setScorePrimary((p) => Math.max(1, p - 1))}
                  className="w-12 sm:w-14 h-11 rounded-l-xl bg-neutral-200 active:bg-neutral-300 font-black text-lg border-2 border-r-0 border-black flex items-center justify-center cursor-pointer touch-manipulation select-none shrink-0"
                >
                  -
                </button>
                <input
                  id={`seconds-${challenge.id}`}
                  type="number"
                  inputMode="decimal"
                  min={0.1}
                  step={0.1}
                  value={scorePrimary}
                  onChange={(e) => setScorePrimary(Number(e.target.value))}
                  className="w-full h-11 text-center font-black text-base sm:text-lg border-y-2 border-black focus:outline-none focus:ring-2 focus:ring-inset focus:ring-black/20"
                />
                <button
                  type="button"
                  onClick={() => setScorePrimary((p) => p + 1)}
                  className="w-12 sm:w-14 h-11 rounded-r-xl bg-neutral-200 active:bg-neutral-300 font-black text-lg border-2 border-l-0 border-black flex items-center justify-center cursor-pointer touch-manipulation select-none shrink-0"
                >
                  +
                </button>
              </div>
            </div>
          ) : (
            <div>
              <label htmlFor={`primary-score-${challenge.id}`} className="block text-xs font-bold text-neutral-600 mb-1">
                {challenge.trackingFormat === "wins"
                  ? challenge.scoreUnit === "points"
                    ? "Points Won"
                    : challenge.scoreUnit === "games"
                    ? "Games Won"
                    : "Wins"
                  : `Record ${challenge.scoreUnit}`}
              </label>
              <div className="flex items-center">
                <button
                  type="button"
                  onClick={() => setScorePrimary((p) => Math.max(0, p - 1))}
                  className="w-12 sm:w-14 h-11 rounded-l-xl bg-neutral-200 active:bg-neutral-300 font-black text-lg border-2 border-r-0 border-black flex items-center justify-center cursor-pointer touch-manipulation select-none shrink-0"
                >
                  -
                </button>
                <input
                  id={`primary-score-${challenge.id}`}
                  type="number"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  min={0}
                  value={scorePrimary}
                  onChange={(e) => setScorePrimary(Number(e.target.value))}
                  className="w-full h-11 text-center font-black text-base sm:text-lg border-y-2 border-black focus:outline-none focus:ring-2 focus:ring-inset focus:ring-black/20"
                />
                <button
                  type="button"
                  onClick={() => setScorePrimary((p) => p + 1)}
                  className="w-12 sm:w-14 h-11 rounded-r-xl bg-neutral-200 active:bg-neutral-300 font-black text-lg border-2 border-l-0 border-black flex items-center justify-center cursor-pointer touch-manipulation select-none shrink-0"
                >
                  +
                </button>
              </div>
            </div>
          )}

          {/* Accuracy Live Preview */}
          {calculatedAccuracy !== null && (
            <div className="text-center py-1.5 px-2 rounded-xl bg-neutral-100 border border-black/10 text-xs font-black text-black">
              Result: {scorePrimary}/{scoreSecondary} ({calculatedAccuracy}%)
            </div>
          )}

          {/* Partner selector for partner drills only */}
          {challenge.participantFormat === "partner" && rosterPlayers.length > 0 && (
            <div className="space-y-2.5">
              <div>
                <label htmlFor={`partner-select-${challenge.id}`} className="block text-xs font-bold text-neutral-600 mb-1">
                  Partner / Co-Participant (Optional)
                </label>
                <select
                  id={`partner-select-${challenge.id}`}
                  value={selectedPartnerId}
                  onChange={(e) => {
                    setSelectedPartnerId(e.target.value);
                    if (!e.target.value) {
                      setPartnerScoreInput("0");
                      setPartnerAttemptsInput("");
                    }
                  }}
                  className="w-full h-11 px-3 text-base sm:text-xs font-bold rounded-xl border-2 border-black bg-white focus:outline-none focus:ring-2 focus:ring-inset focus:ring-black/20"
                >
                  <option value="">Solo or Partner not on roster</option>
                  {rosterPlayers.map((player) => (
                    <option key={player.id} value={player.id}>
                      {player.name} {player.username ? `(@${player.username})` : ""}
                    </option>
                  ))}
                </select>
              </div>

              {selectedPartnerId && (
                <div className="p-3 rounded-xl bg-neutral-50 border border-black/20 space-y-2">
                  <label
                    htmlFor={`partner-score-${challenge.id}`}
                    className="block text-xs font-bold text-black"
                  >
                    {challenge.trackingFormat === "accuracy"
                      ? `How many shots did ${selectedPartner?.name ?? "your partner"} make?`
                      : challenge.trackingFormat === "timed"
                      ? `${selectedPartner?.name ?? "Partner"}'s duration (seconds)`
                      : `How many ${challenge.scoreUnit} did ${selectedPartner?.name ?? "your partner"} get?`}
                  </label>
                  <div className={challenge.trackingFormat === "accuracy" ? "grid grid-cols-2 gap-2" : ""}>
                    <input
                      id={`partner-score-${challenge.id}`}
                      type="number"
                      inputMode={challenge.trackingFormat === "timed" ? "decimal" : "numeric"}
                      pattern={challenge.trackingFormat === "timed" ? undefined : "[0-9]*"}
                      min={0}
                      step={challenge.trackingFormat === "timed" ? 0.1 : 1}
                      placeholder="0"
                      value={partnerScoreInput}
                      onChange={(e) => setPartnerScoreInput(e.target.value)}
                      className="w-full h-10 px-3 text-sm font-bold rounded-xl border-2 border-black bg-white focus:outline-none focus:ring-2 focus:ring-inset focus:ring-black/20"
                    />
                    {challenge.trackingFormat === "accuracy" && (
                      <input
                        id={`partner-attempts-${challenge.id}`}
                        type="number"
                        inputMode="numeric"
                        pattern="[0-9]*"
                        min={1}
                        aria-label="Partner total attempts"
                        placeholder={`Attempts (${scoreSecondary})`}
                        value={partnerAttemptsInput}
                        onChange={(e) => setPartnerAttemptsInput(e.target.value)}
                        className="w-full h-10 px-3 text-sm font-bold rounded-xl border-2 border-black bg-white focus:outline-none focus:ring-2 focus:ring-inset focus:ring-black/20"
                      />
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Practice Date */}
          <div>
            <label htmlFor={`practice-date-${challenge.id}`} className="block text-xs font-bold text-neutral-600 mb-1">
              Practice Date
            </label>
            <input
              id={`practice-date-${challenge.id}`}
              type="date"
              max={todayStr}
              value={practiceDate}
              onChange={(e) => setPracticeDate(e.target.value)}
              className="w-full h-11 px-3 text-base sm:text-xs font-bold rounded-xl border-2 border-black/20 focus:border-black focus:outline-none bg-white"
            />
          </div>

          {/* Quick Notes */}
          <div>
            <input
              type="text"
              placeholder="Optional notes (e.g. crosscourt wind)"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              maxLength={200}
              className="w-full h-11 px-3 text-base sm:text-xs rounded-xl border-2 border-black/20 focus:border-black focus:outline-none bg-white"
            />
          </div>

          {/* Feedback banner */}
          {feedback && (
            <div
              role="status"
              className={`p-2.5 rounded-xl text-xs font-bold flex items-center gap-2 ${
                feedback.success
                  ? "bg-lime-100 text-lime-900 border border-lime-500"
                  : "bg-rose-100 text-rose-900 border border-rose-500"
              }`}
            >
              {feedback.success && <CheckIcon className="w-3.5 h-3.5 text-lime-700 stroke-2 shrink-0" />}
              <span className="leading-tight">{feedback.message}</span>
              {feedback.isPersonalBest && lastSavedResultId && (
                <span className="ml-auto px-1.5 py-0.5 rounded bg-[#ccff00] text-black text-xs font-bold border border-black shrink-0">
                  New PB!
                </span>
              )}
              {lastSavedResultId && (
                <button
                  type="button"
                  onClick={handleUndo}
                  disabled={isUndoing}
                  className={`${feedback.isPersonalBest ? "" : "ml-auto "}min-h-[32px] px-2.5 rounded-lg bg-white hover:bg-neutral-100 text-black border-2 border-black text-xs font-bold shadow-[1px_1px_0px_0px_#000] active:translate-x-[1px] active:translate-y-[1px] shrink-0 cursor-pointer touch-manipulation select-none disabled:opacity-50 transition-colors`}
                >
                  {isUndoing ? "Undoing..." : "Undo"}
                </button>
              )}
            </div>
          )}

          {/* Submit Action */}
          <button
            type="submit"
            disabled={isPending || isUndoing}
            className="w-full min-h-[44px] py-2.5 px-4 rounded-xl bg-[#ccff00] hover:bg-[#b8eb00] text-black border-2 border-black text-sm sm:text-sm font-bold shadow-[2px_2px_0px_0px_#000] active:translate-x-[1px] active:translate-y-[1px] transition-colors cursor-pointer disabled:cursor-not-allowed disabled:shadow-none disabled:bg-neutral-200 disabled:text-neutral-600 disabled:border-neutral-400 disabled:hover:bg-neutral-200 touch-manipulation select-none"
          >
            {isPending ? "Saving..." : lastSavedResultId ? "Save Another Attempt" : "Save Attempt"}
          </button>
        </form>
      ) : null}
    </div>
  );
}

