"use client";

import React, { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { deleteTrainingResultAction, updateTrainingResultAction } from "@/app/actions/training";
import type { ChallengeTemplateRecord } from "@/lib/domain/types";
import type { LastResultSummary } from "@/lib/domain/training-history";
import { InlineResultLogger, type RosterPlayerOption } from "@/components/training/inline-result-logger";

function toLocalDateStr(dateInput: Date | string): string {
  const d = new Date(dateInput);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

interface AttemptEditFormProps {
  readonly resultId: string;
  readonly challenge: ChallengeTemplateRecord;
  readonly groupId?: string | null;
  readonly initialScorePrimary: number;
  readonly initialScoreSecondary?: number | null;
  readonly initialNotes?: string | null;
  readonly initialRecordedAt: Date | string;
  readonly attemptLabel: string;
  readonly dateLabel?: string;
  readonly isPartnerAttempt?: boolean;
  readonly showDeleteInside?: boolean;
  readonly className?: string;
  readonly onCancel: () => void;
  readonly onSaved?: () => void;
  readonly onDeleted?: () => void;
}

function AttemptEditForm({
  resultId,
  challenge,
  groupId,
  initialScorePrimary,
  initialScoreSecondary,
  initialNotes,
  initialRecordedAt,
  attemptLabel,
  dateLabel = "Practice Date",
  isPartnerAttempt = false,
  showDeleteInside = false,
  className = "",
  onCancel,
  onSaved,
  onDeleted,
}: AttemptEditFormProps) {
  const router = useRouter();
  const [scorePrimaryInput, setScorePrimaryInput] = useState<string>(String(initialScorePrimary));
  const [scoreSecondaryInput, setScoreSecondaryInput] = useState<string>(String(initialScoreSecondary ?? 20));
  const [practiceDate, setPracticeDate] = useState<string>(() => toLocalDateStr(initialRecordedAt));
  const [notes, setNotes] = useState<string>(initialNotes ?? "");
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const todayStr = toLocalDateStr(new Date());

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const parsedPrimary = Number(scorePrimaryInput);
    const parsedSecondary = challenge.trackingFormat === "accuracy" ? Number(scoreSecondaryInput) : null;
    if (scorePrimaryInput.trim() === "" || !Number.isFinite(parsedPrimary)) {
      setError("Please enter a valid score.");
      return;
    }
    if (
      challenge.trackingFormat === "accuracy" &&
      (scoreSecondaryInput.trim() === "" || !Number.isFinite(parsedSecondary))
    ) {
      setError("Please enter a valid total attempts count.");
      return;
    }
    startTransition(async () => {
      const res = await updateTrainingResultAction({
        resultId,
        challengeId: challenge.id,
        groupId: groupId ?? null,
        scorePrimary: parsedPrimary,
        scoreSecondary: parsedSecondary,
        notes: notes.trim() ? notes.trim() : null,
        practiceDate: practiceDate || undefined,
      });
      if (res.ok) {
        onCancel();
        router.refresh();
        onSaved?.();
      } else {
        setError(res.error);
      }
    });
  };

  return (
    <form
      onSubmit={handleSave}
      className={`w-full p-3 rounded-xl bg-white border-2 border-black space-y-2.5 ${className}`}
    >
      {isPartnerAttempt && (
        <p className="text-[11px] font-bold text-neutral-600">
          Updating your score only (your partner&apos;s score stays unchanged).
        </p>
      )}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        <div>
          <label htmlFor={`edit-primary-${resultId}`} className="block text-[11px] font-bold text-neutral-600 mb-1">
            {challenge.trackingFormat === "accuracy"
              ? "Shots In"
              : challenge.trackingFormat === "timed"
              ? "Duration (sec)"
              : challenge.scoreUnit}
          </label>
          <input
            id={`edit-primary-${resultId}`}
            type="number"
            inputMode={challenge.trackingFormat === "timed" ? "decimal" : "numeric"}
            pattern={challenge.trackingFormat === "timed" ? undefined : "[0-9]*"}
            min={0}
            step={challenge.trackingFormat === "timed" ? 0.1 : 1}
            value={scorePrimaryInput}
            onChange={(e) => setScorePrimaryInput(e.target.value)}
            className="w-full h-11 px-3 text-base font-bold rounded-lg border-2 border-black bg-white focus:outline-none focus:ring-2 focus:ring-inset focus:ring-black/20"
          />
        </div>

        {challenge.trackingFormat === "accuracy" && (
          <div>
            <label htmlFor={`edit-secondary-${resultId}`} className="block text-[11px] font-bold text-neutral-600 mb-1">
              Total Attempts
            </label>
            <input
              id={`edit-secondary-${resultId}`}
              type="number"
              inputMode="numeric"
              pattern="[0-9]*"
              min={1}
              value={scoreSecondaryInput}
              onChange={(e) => setScoreSecondaryInput(e.target.value)}
              className="w-full h-11 px-3 text-base font-bold rounded-lg border-2 border-black bg-white focus:outline-none focus:ring-2 focus:ring-inset focus:ring-black/20"
            />
          </div>
        )}

        {!isPartnerAttempt && (
          <>
            <div className="min-w-0">
              <label htmlFor={`edit-date-${resultId}`} className="block text-[11px] font-bold text-neutral-600 mb-1">
                {dateLabel}
              </label>
              <input
                id={`edit-date-${resultId}`}
                type="date"
                max={todayStr}
                value={practiceDate}
                onChange={(e) => setPracticeDate(e.target.value)}
                className="w-full h-11 px-3 text-base font-bold rounded-lg border-2 border-black bg-white focus:outline-none focus:ring-2 focus:ring-inset focus:ring-black/20"
              />
            </div>

            <div className={challenge.trackingFormat === "accuracy" ? "" : "sm:col-span-2"}>
              <label htmlFor={`edit-notes-${resultId}`} className="block text-[11px] font-bold text-neutral-600 mb-1">
                Notes
              </label>
              <input
                id={`edit-notes-${resultId}`}
                type="text"
                maxLength={500}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Optional notes"
                className="w-full h-11 px-3 text-base rounded-lg border-2 border-black/30 focus:border-black bg-white focus:outline-none"
              />
            </div>
          </>
        )}
      </div>

      {error && (
        <p role="alert" className="text-xs font-bold text-rose-700">
          {error}
        </p>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          {showDeleteInside && (
            <DeleteAttemptButton
              resultId={resultId}
              challengeId={challenge.id}
              groupId={groupId ?? null}
              attemptLabel={attemptLabel}
              onDeleted={() => {
                onCancel();
                onDeleted?.();
              }}
            />
          )}
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={isPending}
            onClick={onCancel}
            className="min-h-11 px-3.5 rounded-lg bg-white border-2 border-black text-xs font-bold cursor-pointer touch-manipulation select-none"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={isPending}
            className="min-h-11 px-3.5 rounded-lg bg-accent hover:bg-accent-hover text-black border-2 border-black text-xs font-bold shadow-[2px_2px_0px_0px_#000] cursor-pointer touch-manipulation select-none disabled:opacity-50"
          >
            {isPending ? "Saving..." : "Save Changes"}
          </button>
        </div>
      </div>
    </form>
  );
}

/** Result logger for the drill history page; refreshes the history after a save or undo. */
export function DrillHistoryLogger({
  challenge,
  groupId,
  rosterPlayers,
  lastResult,
  personalBest = null,
}: {
  readonly challenge: ChallengeTemplateRecord;
  readonly groupId?: string | null;
  readonly rosterPlayers?: readonly RosterPlayerOption[];
  readonly lastResult: LastResultSummary | null;
  readonly personalBest?: number | null;
}) {
  const router = useRouter();
  return (
    <InlineResultLogger
      challenge={challenge}
      groupId={groupId}
      rosterPlayers={rosterPlayers}
      lastResult={lastResult}
      personalBest={personalBest}
      drawerMode={true}
      triggerVariant="volt"
      onResultSaved={() => router.refresh()}
      onResultUndone={() => router.refresh()}
    />
  );
}

/** Full-width attempt row with inline Edit (score, practice date, notes) and optional Delete controls. */
export function EditableAttemptRow({
  resultId,
  challenge,
  groupId,
  initialScorePrimary,
  initialScoreSecondary,
  initialNotes,
  initialRecordedAt,
  attemptLabel,
  canEdit = true,
  canDelete = false,
  deleteInsideEdit = false,
  isPartnerAttempt = false,
  onSaved,
  onDeleted,
  children,
}: {
  readonly resultId: string;
  readonly challenge: ChallengeTemplateRecord;
  readonly groupId?: string | null;
  readonly initialScorePrimary: number;
  readonly initialScoreSecondary?: number | null;
  readonly initialNotes?: string | null;
  readonly initialRecordedAt: Date | string;
  readonly attemptLabel: string;
  readonly canEdit?: boolean;
  readonly canDelete?: boolean;
  readonly deleteInsideEdit?: boolean;
  readonly isPartnerAttempt?: boolean;
  readonly onSaved?: () => void;
  readonly onDeleted?: () => void;
  readonly children: React.ReactNode;
}) {
  const [editing, setEditing] = useState(false);

  return (
    <div className="w-full space-y-2">
      <div className="flex items-center justify-between gap-2.5">
        <div className="min-w-0 flex-1">{children}</div>
        {(canEdit || (canDelete && !deleteInsideEdit)) && (
          <div className="flex items-center gap-1 shrink-0">
            {canEdit && (
              <button
                type="button"
                onClick={() => setEditing((prev) => !prev)}
                aria-label={editing ? `Close edit for ${attemptLabel}` : `Edit attempt ${attemptLabel}`}
                className="min-h-11 min-w-[44px] px-2.5 rounded-lg text-xs font-bold text-neutral-600 hover:text-black hover:bg-neutral-100 cursor-pointer touch-manipulation select-none"
              >
                {editing ? "Close" : "Edit"}
              </button>
            )}
            {canDelete && !deleteInsideEdit && (
              <DeleteAttemptButton
                resultId={resultId}
                challengeId={challenge.id}
                groupId={groupId ?? null}
                attemptLabel={attemptLabel}
                onDeleted={onDeleted}
              />
            )}
          </div>
        )}
      </div>

      {editing && (
        <AttemptEditForm
          resultId={resultId}
          challenge={challenge}
          groupId={groupId}
          initialScorePrimary={initialScorePrimary}
          initialScoreSecondary={initialScoreSecondary}
          initialNotes={initialNotes}
          initialRecordedAt={initialRecordedAt}
          attemptLabel={attemptLabel}
          dateLabel="Practice Date"
          isPartnerAttempt={isPartnerAttempt}
          showDeleteInside={canDelete && deleteInsideEdit}
          onCancel={() => setEditing(false)}
          onSaved={onSaved}
          onDeleted={onDeleted}
        />
      )}
    </div>
  );
}

/** Inline editor for updating a previously recorded attempt's score, date, or notes. */
export function EditAttemptButton({
  resultId,
  challenge,
  groupId,
  initialScorePrimary,
  initialScoreSecondary,
  initialNotes,
  initialRecordedAt,
  attemptLabel,
  onSaved,
}: {
  readonly resultId: string;
  readonly challenge: ChallengeTemplateRecord;
  readonly groupId?: string | null;
  readonly initialScorePrimary: number;
  readonly initialScoreSecondary?: number | null;
  readonly initialNotes?: string | null;
  readonly initialRecordedAt: Date | string;
  readonly attemptLabel: string;
  readonly onSaved?: () => void;
}) {
  const [editing, setEditing] = useState(false);

  if (!editing) {
    return (
      <button
        type="button"
        onClick={() => setEditing(true)}
        aria-label={`Edit attempt ${attemptLabel}`}
        className="min-h-[36px] px-2.5 rounded-lg text-xs font-bold text-neutral-600 hover:text-black hover:bg-neutral-100 cursor-pointer touch-manipulation select-none"
      >
        Edit
      </button>
    );
  }

  return (
    <AttemptEditForm
      resultId={resultId}
      challenge={challenge}
      groupId={groupId}
      initialScorePrimary={initialScorePrimary}
      initialScoreSecondary={initialScoreSecondary}
      initialNotes={initialNotes}
      initialRecordedAt={initialRecordedAt}
      attemptLabel={attemptLabel}
      dateLabel="Date"
      className="mt-2"
      onCancel={() => setEditing(false)}
      onSaved={onSaved}
    />
  );
}

/** Two-step delete for correcting a logged attempt from the history list. */
export function DeleteAttemptButton({
  resultId,
  challengeId,
  groupId,
  attemptLabel,
  onDeleted,
}: {
  readonly resultId: string;
  readonly challengeId: string;
  readonly groupId?: string | null;
  /** Describes the attempt for screen readers, e.g. "16/20 (80%) on Nov 18". */
  readonly attemptLabel: string;
  readonly onDeleted?: () => void;
}) {
  const router = useRouter();
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  if (!confirming) {
    return (
      <button
        type="button"
        onClick={() => {
          setError(null);
          setConfirming(true);
        }}
        aria-label={`Delete attempt ${attemptLabel}`}
        className="min-h-11 px-2.5 rounded-lg text-xs font-bold text-neutral-600 hover:text-black hover:bg-neutral-100 cursor-pointer touch-manipulation select-none"
      >
        Delete
      </button>
    );
  }

  return (
    <div className="flex flex-wrap items-center justify-end gap-1.5">
      {error && (
        <span role="alert" className="text-xs font-bold text-rose-700">
          {error}
        </span>
      )}
      <button
        type="button"
        disabled={isPending}
        onClick={() => {
          startTransition(async () => {
            const res = await deleteTrainingResultAction({ resultId, challengeId, groupId: groupId ?? null });
            if (res.ok) {
              setConfirming(false);
              router.refresh();
              onDeleted?.();
            } else {
              setError(res.error);
            }
          });
        }}
        aria-label={`Confirm delete attempt ${attemptLabel}`}
        className="min-h-11 px-3 rounded-lg bg-danger hover:bg-danger-hover text-black border-2 border-black text-xs font-bold cursor-pointer touch-manipulation select-none disabled:opacity-50"
      >
        {isPending ? "Deleting..." : error ? "Retry delete" : "Delete"}
      </button>
      <button
        type="button"
        disabled={isPending}
        onClick={() => setConfirming(false)}
        className="min-h-11 px-3 rounded-lg bg-white border-2 border-black text-xs font-bold cursor-pointer touch-manipulation select-none"
      >
        Keep
      </button>
    </div>
  );
}
