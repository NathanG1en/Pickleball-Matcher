"use client";

import React, { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { deleteTrainingResultAction, recordTrainingResultAction } from "@/app/actions/training";
import type { ChallengeTemplateRecord } from "@/lib/domain/types";
import { CalendarIcon, CheckIcon } from "@/components/ui/icons";
import { formatMetricDisplay } from "@/lib/domain/training-calculator";
import { formatLastResultValue, type LastResultSummary } from "@/lib/domain/training-history";

export interface RosterPlayerOption {
  readonly id: string;
  readonly name: string;
  readonly username?: string | null;
}

function getTodayDateStr(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

function formatToggleDateLabel(dateStr: string, todayStr: string): string {
  if (dateStr === todayStr) return "Today";
  const parts = dateStr.split("-").map(Number);
  if (parts.length === 3 && parts[0] && parts[1] && parts[2]) {
    const d = new Date(parts[0], parts[1] - 1, parts[2]);
    return d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
  }
  return dateStr;
}

function formatMetricInputLabel(challenge: ChallengeTemplateRecord): string {
  if (challenge.trackingFormat === "timed") return "Duration (Seconds)";
  if (challenge.trackingFormat === "wins") {
    if (challenge.scoreUnit === "points") return "Points Won";
    if (challenge.scoreUnit === "games") return "Games Won";
    return "Wins";
  }
  const unit = challenge.scoreUnit.trim();
  if (!unit) return "Score";
  return unit.charAt(0).toUpperCase() + unit.slice(1);
}

export interface InlineResultLoggerProps {
  readonly challenge: ChallengeTemplateRecord;
  readonly groupId?: string | null;
  readonly planItemId?: string | null;
  readonly rosterPlayers?: readonly RosterPlayerOption[];
  readonly currentUserId?: string | null;
  readonly onResultSaved?: (
    metricValue: number,
    isPersonalBest: boolean,
    details?: { readonly resultId: string; readonly pointsEarned: number },
  ) => void;
  /** Called after a saved attempt is undone, with the drill's personal best after removal. */
  readonly onResultUndone?: (personalBest: number | null) => void;
  readonly initialOpen?: boolean;
  /** Optional YYYY-MM-DD initial date for logging past-date practice. */
  readonly initialDateStr?: string;
  /** The player's most recent result for this drill, shown beside the new entry and used to pre-fill it. */
  readonly lastResult?: LastResultSummary | null;
  /** The player's all-time personal best metric for this drill, shown inline for context. */
  readonly personalBest?: number | null;
  readonly hideToggleButton?: boolean;
  readonly hideCloseButton?: boolean;
  /** Compact borderless layout used inside DrillPreviewDrawer with collapsible date & note rows. */
  readonly drawerMode?: boolean;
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
  personalBest = null,
  initialOpen = false,
  initialDateStr,
  hideToggleButton = false,
  hideCloseButton = false,
  drawerMode = false,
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
  const [showDatePicker, setShowDatePicker] = useState(() => !drawerMode || Boolean(initialDateStr && initialDateStr !== todayStr));
  const [showNoteInput, setShowNoteInput] = useState(() => !drawerMode);
  const [feedback, setFeedback] = useState<{
    success: boolean;
    message: string;
    isPersonalBest?: boolean;
  } | null>(null);

  // Built-in stopwatch for timed drills
  const [timerRunning, setTimerRunning] = useState(false);
  const [elapsedMs, setElapsedMs] = useState(0);
  const timerStartRef = useRef<number | null>(null);

  // Live courtside tally mode for accuracy drills
  const [tallyMode, setTallyMode] = useState(false);

  useEffect(() => {
    if (!timerRunning) return;
    const id = setInterval(() => {
      if (timerStartRef.current !== null) {
        setElapsedMs(Date.now() - timerStartRef.current);
      }
    }, 100);
    return () => clearInterval(id);
  }, [timerRunning]);

  const handleToggleTimer = () => {
    if (timerRunning) {
      const totalMs = timerStartRef.current !== null ? Date.now() - timerStartRef.current : elapsedMs;
      setTimerRunning(false);
      setElapsedMs(totalMs);
      const seconds = Math.max(0.1, Math.round(totalMs / 100) / 10);
      setScorePrimary(seconds);
    } else {
      timerStartRef.current = Date.now() - elapsedMs;
      setTimerRunning(true);
    }
  };

  const handleResetTimer = () => {
    setTimerRunning(false);
    setElapsedMs(0);
    timerStartRef.current = null;
  };

  const handleToggleTally = () => {
    if (!tallyMode) {
      setScorePrimary(0);
      setScoreSecondary(0);
      setTallyMode(true);
    } else {
      if (scoreSecondary === 0) {
        setScoreSecondary(lastResult?.scoreSecondary ?? 20);
      }
      setTallyMode(false);
    }
  };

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
          onResultSaved(result.data.metricValue, result.data.isPersonalBest, {
            resultId: result.data.resultId,
            pointsEarned: result.data.pointsEarned,
          });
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

  const lastResultDisplay = lastResult ? formatLastResultValue(challenge, lastResult) : null;
  const personalBestDisplay =
    personalBest !== null && personalBest !== undefined
      ? formatMetricDisplay({
          trackingFormat: challenge.trackingFormat,
          metricValue: personalBest,
          scoreUnit: challenge.scoreUnit,
        })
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
              ? "bg-accent hover:bg-accent-hover"
              : "bg-white hover:bg-accent active:bg-accent"
          }`}
        >
          <span>{triggerLabel}</span>
        </button>
      ) : isOpen ? (
        <form
          onSubmit={handleSubmit}
          className={
            drawerMode
              ? "space-y-4 max-w-full"
              : "p-3.5 sm:p-4 bg-white/95 rounded-2xl border-2 border-black space-y-3.5 overflow-hidden max-w-full"
          }
        >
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

          {/* Inline Last Time & Personal Best Context (non-drawer mode, or accuracy mode in drawer) */}
          {(lastResultDisplay || personalBestDisplay) &&
            (!drawerMode || challenge.trackingFormat === "accuracy") && (
              <div
                data-testid={`logger-context-${challenge.id}`}
                className={
                  drawerMode
                    ? "flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-xs font-bold text-neutral-600"
                    : "flex flex-wrap items-center justify-between gap-x-3 gap-y-1 px-3 py-2 rounded-xl bg-neutral-100 border border-black/15 text-xs"
                }
              >
                {lastResultDisplay && (
                  <span className="font-bold text-neutral-700">
                    Last: <strong className="font-black text-black tabular-nums">{lastResultDisplay}</strong>
                  </span>
                )}
                {personalBestDisplay && (
                  <span className="font-bold text-neutral-700">
                    PB: <strong className="font-black text-black tabular-nums">{personalBestDisplay}</strong>
                  </span>
                )}
              </div>
            )}

          {/* Stepper Inputs tailored to tracking format */}
          {challenge.trackingFormat === "accuracy" ? (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5" role="group" aria-label="Attempt presets">
                  {[10, 20, 25, 50].map((preset) => {
                    const isActive = !tallyMode && scoreSecondary === preset;
                    return (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => {
                          setTallyMode(false);
                          setScoreSecondary(preset);
                          setScorePrimary((p) => Math.min(p, preset));
                        }}
                        className={`px-2.5 py-1 rounded-lg border-2 border-black text-xs font-bold tabular-nums cursor-pointer touch-manipulation select-none transition-colors ${
                          isActive
                            ? "bg-black text-accent"
                            : "bg-white text-black hover:bg-neutral-100"
                        }`}
                      >
                        {preset}
                      </button>
                    );
                  })}
                </div>
                <button
                  type="button"
                  onClick={handleToggleTally}
                  aria-pressed={tallyMode}
                  className={`px-2.5 py-1 rounded-lg border-2 border-black text-xs font-bold cursor-pointer touch-manipulation select-none transition-colors ${
                    tallyMode
                      ? "bg-black text-accent"
                      : "bg-white text-black hover:bg-neutral-100"
                  }`}
                >
                  {tallyMode ? "Manual" : "Live tally"}
                </button>
              </div>

              {tallyMode ? (
                <div className="space-y-2">
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setScorePrimary((p) => p + 1);
                        setScoreSecondary((s) => s + 1);
                      }}
                      className="min-h-[48px] py-2.5 px-3 rounded-xl bg-accent hover:bg-accent-hover text-black border-2 border-black text-sm font-black shadow-[2px_2px_0px_0px_#000] active:translate-x-[1px] active:translate-y-[1px] cursor-pointer touch-manipulation select-none"
                    >
                      +1 Made
                    </button>
                    <button
                      type="button"
                      onClick={() => setScoreSecondary((s) => s + 1)}
                      className="min-h-[48px] py-2.5 px-3 rounded-xl bg-white hover:bg-neutral-100 text-black border-2 border-black text-sm font-black shadow-[2px_2px_0px_0px_#000] active:translate-x-[1px] active:translate-y-[1px] cursor-pointer touch-manipulation select-none"
                    >
                      +1 Missed
                    </button>
                  </div>
                  {scoreSecondary > 0 && (
                    <div className="flex justify-end">
                      <button
                        type="button"
                        onClick={() => {
                          setScorePrimary(0);
                          setScoreSecondary(0);
                        }}
                        className="text-xs font-bold text-neutral-600 hover:text-black underline cursor-pointer"
                      >
                        Reset tally
                      </button>
                    </div>
                  )}
                </div>
              ) : (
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
                        className="w-full min-w-0 h-11 text-center font-black text-base sm:text-lg border-y-2 border-black focus:outline-none focus:bg-surface"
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
                        className="w-full min-w-0 h-11 text-center font-black text-base sm:text-lg border-y-2 border-black focus:outline-none focus:bg-surface"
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
              )}
            </div>
          ) : (
            (() => {
              const isTimed = challenge.trackingFormat === "timed";
              const inputId = isTimed
                ? `seconds-${challenge.id}`
                : `primary-score-${challenge.id}`;
              const label = isTimed
                ? "Duration (Seconds)"
                : challenge.trackingFormat === "wins"
                ? challenge.scoreUnit === "points"
                  ? "Points Won"
                  : challenge.scoreUnit === "games"
                  ? "Games Won"
                  : "Wins"
                : `Record ${challenge.scoreUnit}`;
              return (
                <div className="space-y-2.5">
                  {isTimed && (
                    <div
                      data-testid={`drill-stopwatch-${challenge.id}`}
                      className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-surface border-2 border-black"
                    >
                      <span className="font-mono text-lg font-black text-black tabular-nums">
                        {(elapsedMs / 1000).toFixed(1)}s
                      </span>
                      <div className="flex items-center gap-1.5">
                        {elapsedMs > 0 && !timerRunning && (
                          <button
                            type="button"
                            onClick={handleResetTimer}
                            className="min-h-9 px-2.5 rounded-lg bg-white hover:bg-neutral-100 text-black border-2 border-black text-xs font-bold cursor-pointer touch-manipulation select-none"
                          >
                            Reset
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={handleToggleTimer}
                          className={`min-h-9 px-3.5 rounded-lg border-2 border-black text-xs font-bold shadow-[2px_2px_0px_0px_#000] active:translate-x-[1px] active:translate-y-[1px] cursor-pointer touch-manipulation select-none transition-colors ${
                            timerRunning
                              ? "bg-black text-accent"
                              : "bg-accent hover:bg-accent-hover text-black"
                          }`}
                        >
                          {timerRunning ? "Stop" : elapsedMs > 0 ? "Resume" : "Start Timer"}
                        </button>
                      </div>
                    </div>
                  )}

                  <div>
                    <div className="flex flex-wrap items-baseline justify-between gap-2 mb-1.5">
                      <label
                        htmlFor={inputId}
                        className={
                          drawerMode
                            ? "text-sm font-extrabold text-black"
                            : "block text-xs font-bold text-neutral-600"
                        }
                      >
                        {drawerMode ? formatMetricInputLabel(challenge) : label}
                      </label>
                      {drawerMode && (lastResultDisplay || personalBestDisplay) && (
                        <span
                          data-testid={`logger-context-${challenge.id}`}
                          className="text-xs font-bold text-neutral-600 tabular-nums"
                        >
                          {[
                            lastResultDisplay ? `Last: ${lastResultDisplay}` : null,
                            personalBestDisplay ? `PB: ${personalBestDisplay}` : null,
                          ]
                            .filter(Boolean)
                            .join(" · ")}
                        </span>
                      )}
                    </div>
                    {drawerMode ? (
                      <div className="flex items-stretch rounded-2xl border-2 border-black bg-white overflow-hidden">
                        <button
                          type="button"
                          aria-label={`Decrease ${formatMetricInputLabel(challenge)}`}
                          onClick={() => setScorePrimary((p) => Math.max(isTimed ? 1 : 0, p - 1))}
                          className="w-16 h-16 sm:h-[72px] bg-canvas hover:bg-neutral-200 active:bg-neutral-300 border-r-2 border-black font-black text-2xl text-black flex items-center justify-center cursor-pointer touch-manipulation select-none shrink-0"
                        >
                          −
                        </button>
                        <input
                          id={inputId}
                          type="number"
                          inputMode={isTimed ? "decimal" : "numeric"}
                          pattern={isTimed ? undefined : "[0-9]*"}
                          min={isTimed ? 0.1 : 0}
                          step={isTimed ? 0.1 : undefined}
                          value={scorePrimary}
                          onChange={(e) => setScorePrimary(Number(e.target.value))}
                          className="w-full min-w-0 h-16 sm:h-[72px] text-center font-display !text-[34px] sm:!text-[38px] leading-none font-black text-black bg-white tabular-nums focus:outline-none focus:bg-surface"
                        />
                        <button
                          type="button"
                          aria-label={`Increase ${formatMetricInputLabel(challenge)}`}
                          onClick={() => setScorePrimary((p) => p + 1)}
                          className="w-16 h-16 sm:h-[72px] bg-canvas hover:bg-neutral-200 active:bg-neutral-300 border-l-2 border-black font-black text-2xl text-black flex items-center justify-center cursor-pointer touch-manipulation select-none shrink-0"
                        >
                          +
                        </button>
                      </div>
                    ) : (
                      <div className="flex items-center">
                        <button
                          type="button"
                          onClick={() => setScorePrimary((p) => Math.max(isTimed ? 1 : 0, p - 1))}
                          className="w-12 sm:w-14 h-11 rounded-l-xl bg-neutral-200 active:bg-neutral-300 font-black text-lg border-2 border-r-0 border-black flex items-center justify-center cursor-pointer touch-manipulation select-none shrink-0"
                        >
                          -
                        </button>
                        <input
                          id={inputId}
                          type="number"
                          inputMode={isTimed ? "decimal" : "numeric"}
                          pattern={isTimed ? undefined : "[0-9]*"}
                          min={isTimed ? 0.1 : 0}
                          step={isTimed ? 0.1 : undefined}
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
                    )}
                  </div>
                </div>
              );
            })()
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

          {drawerMode ? (
            <div className="space-y-2.5">
              {/* Compact Today Date Toggle + Add/Hide Note Toggle */}
              <div className="flex items-center justify-between gap-3">
                <button
                  type="button"
                  data-testid="toggle-date-btn"
                  aria-expanded={showDatePicker}
                  onClick={() => setShowDatePicker((prev) => !prev)}
                  className="inline-flex min-h-[36px] items-center gap-1.5 text-sm font-bold text-neutral-700 hover:text-black transition-colors cursor-pointer touch-manipulation select-none"
                >
                  <CalendarIcon className="h-4 w-4 text-neutral-600 shrink-0" />
                  <span>{formatToggleDateLabel(practiceDate, todayStr)}</span>
                </button>

                <button
                  type="button"
                  data-testid="toggle-note-btn"
                  aria-expanded={showNoteInput}
                  onClick={() => setShowNoteInput((prev) => !prev)}
                  className="inline-flex min-h-[36px] items-center text-sm font-bold text-neutral-700 hover:text-black transition-colors cursor-pointer touch-manipulation select-none"
                >
                  {showNoteInput ? "− Hide note" : "+ Add note"}
                </button>
              </div>

              {showDatePicker && (
                <div>
                  <label htmlFor={`practice-date-${challenge.id}`} className="sr-only">
                    Practice Date
                  </label>
                  <input
                    id={`practice-date-${challenge.id}`}
                    type="date"
                    max={todayStr}
                    value={practiceDate}
                    onChange={(e) => setPracticeDate(e.target.value)}
                    className="w-full h-12 px-4 text-base font-bold rounded-2xl border-2 border-black focus:outline-none bg-white"
                  />
                </div>
              )}

              {showNoteInput && (
                <div>
                  <input
                    type="text"
                    aria-label="Optional note"
                    placeholder="Optional note (e.g. felt solid on backhand)"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    maxLength={200}
                    className="w-full h-12 px-4 text-base rounded-2xl border-2 border-black focus:outline-none bg-white"
                  />
                </div>
              )}
            </div>
          ) : (
            <>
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
            </>
          )}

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
                <span className="ml-auto px-1.5 py-0.5 rounded bg-accent text-black text-xs font-bold border border-black shrink-0">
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
            className={`w-full px-4 bg-accent hover:bg-accent-hover text-black border-2 border-black transition-colors cursor-pointer disabled:cursor-not-allowed disabled:shadow-none disabled:bg-neutral-200 disabled:text-neutral-600 disabled:border-neutral-400 disabled:hover:bg-neutral-200 touch-manipulation select-none ${
              drawerMode
                ? "min-h-[52px] py-3 rounded-2xl text-base font-black shadow-[3px_3px_0px_0px_#000] active:translate-x-0.5 active:translate-y-0.5 active:shadow-[1px_1px_0px_0px_#000]"
                : "min-h-[44px] py-2.5 rounded-xl text-sm font-bold shadow-[2px_2px_0px_0px_#000] active:translate-x-[1px] active:translate-y-[1px]"
            }`}
          >
            {isPending ? "Saving..." : lastSavedResultId ? "Save Another Attempt" : "Save Attempt"}
          </button>
        </form>
      ) : null}
    </div>
  );
}

