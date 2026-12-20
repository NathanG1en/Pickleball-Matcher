"use client";

import React, { useMemo, useState } from "react";
import { BottomSheet } from "@/components/ui/bottom-sheet";
import type {
  NotificationDispatchSummary,
  SerializedCourtPollDetails,
} from "@/lib/polls/types";
import { getBrowserTimeZone, toLocalDateTimeInput } from "./poll-client-utils";
import { PollTimeDate } from "./poll-time-date";

export function ConfirmVenueSheet({
  data,
  disabled,
  onConfirmed,
  onError,
  onClearFeedback,
}: {
  data: SerializedCourtPollDetails;
  disabled: boolean;
  onConfirmed: (poll: SerializedCourtPollDetails, summary: NotificationDispatchSummary | null) => void;
  onError: (message: string | null) => void;
  onClearFeedback: () => void;
}) {
  const [showConfirmSheet, setShowConfirmSheet] = useState(false);
  const [confirmOptionId, setConfirmOptionId] = useState<string>(
    () => data.poll.confirmedOptionId ?? data.options[0]?.id ?? "",
  );
  const [confirmPlayAt, setConfirmPlayAt] = useState<string>(() =>
    toLocalDateTimeInput(data.poll.playAt),
  );
  const [editingConfirmTime, setEditingConfirmTime] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [sheetError, setSheetError] = useState<string | null>(null);

  const maxVotes = useMemo(
    () => data.options.reduce((max, opt) => Math.max(max, opt.voteCount), 0),
    [data.options],
  );

  const leadingOption = useMemo(
    () => (maxVotes > 0 ? data.options.find((opt) => opt.voteCount === maxVotes) ?? null : null),
    [data.options, maxVotes],
  );

  const selectedConfirmOption = useMemo(
    () => data.options.find((opt) => opt.id === confirmOptionId) ?? null,
    [data.options, confirmOptionId],
  );

  function handleOpenConfirmSheet() {
    onError(null);
    setSheetError(null);
    setConfirmOptionId(leadingOption?.id ?? data.options[0]?.id ?? "");
    setConfirmPlayAt(toLocalDateTimeInput(data.poll.playAt));
    setEditingConfirmTime(false);
    setShowConfirmSheet(true);
  }

  async function handleConfirmAndNotify() {
    onError(null);
    setSheetError(null);
    onClearFeedback();
    if (!confirmOptionId) {
      setSheetError("Pick a court before confirming.");
      return;
    }
    const parsedPlayAt = editingConfirmTime && confirmPlayAt ? new Date(confirmPlayAt) : null;
    if (editingConfirmTime && (!parsedPlayAt || Number.isNaN(parsedPlayAt.getTime()))) {
      setSheetError("Enter a valid play date and time.");
      return;
    }
    setConfirming(true);
    try {
      const timeZone = getBrowserTimeZone();
      const response = await fetch(`/api/polls/${data.poll.id}/confirm`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          confirmedOptionId: confirmOptionId,
          notify: true,
          timeZone,
          ...(parsedPlayAt ? { playAt: parsedPlayAt.toISOString() } : {}),
        }),
      });
      const payload = (await response.json().catch(() => ({}))) as {
        error?: string;
        poll?: SerializedCourtPollDetails;
        notification?: NotificationDispatchSummary | null;
      };
      if (!response.ok || !payload.poll) {
        setSheetError(payload.error || "Could not confirm court.");
        return;
      }
      setShowConfirmSheet(false);
      setEditingConfirmTime(false);
      onConfirmed(payload.poll, payload.notification ?? null);
    } catch {
      setSheetError("Network error while confirming venue.");
    } finally {
      setConfirming(false);
    }
  }

  return (
    <>
      <section
        data-testid="host-confirm-trigger-card"
        className="rounded-2xl border-[3px] border-black bg-[#FFFDF7] p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3"
      >
        <div className="min-w-0 space-y-0.5">
          <h2 className="font-display text-lg font-black uppercase text-black">
            Finalize court
          </h2>
          <p className="text-xs font-bold text-neutral-700">
            {leadingOption
              ? `Leading: ${leadingOption.courtName} (${leadingOption.voteCount} ${leadingOption.voteCount === 1 ? "vote" : "votes"})`
              : "Ready to lock in a court and notify the group?"}
          </p>
        </div>
        <button
          type="button"
          disabled={disabled || confirming}
          onClick={handleOpenConfirmSheet}
          data-testid="open-confirm-venue-button"
          className="w-full sm:w-auto py-2.5 px-4 rounded-xl bg-black hover:bg-neutral-800 text-[#ccff00] border-2 border-black text-sm font-black shadow-[3px_3px_0px_0px_#000] active:translate-x-0.5 active:translate-y-0.5 transition-[transform,background-color,box-shadow] cursor-pointer disabled:opacity-50"
        >
          Pick Final Court →
        </button>
      </section>

      <BottomSheet
        isOpen={showConfirmSheet}
        onClose={() => {
          if (!confirming) setShowConfirmSheet(false);
        }}
        ariaLabel="Pick final court"
        dataTestId="host-confirm-panel"
      >
        <div className="space-y-4">
          <h2 className="pr-14 font-display text-xl sm:text-2xl font-black uppercase text-black">
            Pick final court
          </h2>

          <div className="space-y-2">
            {data.options.map((option) => {
              const isLeader = maxVotes > 0 && option.voteCount === maxVotes;
              return (
                <label
                  key={option.id}
                  className={`flex items-center justify-between gap-3 rounded-xl border-2 border-black px-3.5 py-2.5 cursor-pointer ${
                    confirmOptionId === option.id ? "bg-[#fef08a]" : "bg-white"
                  }`}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <input
                      type="radio"
                      name="confirm-court"
                      value={option.id}
                      checked={confirmOptionId === option.id}
                      onChange={() => setConfirmOptionId(option.id)}
                      className="h-4 w-4 accent-black shrink-0"
                    />
                    <span className="text-sm font-black text-black truncate">
                      {option.courtName}
                    </span>
                    {isLeader && (
                      <span className="shrink-0 rounded-md border border-black bg-[#ccff00] px-1.5 py-0.5 text-[10px] font-black uppercase leading-none text-black">
                        Most votes
                      </span>
                    )}
                  </span>
                  <span className="font-mono text-xs font-black text-neutral-700 shrink-0">
                    {option.voteCount} {option.voteCount === 1 ? "vote" : "votes"}
                  </span>
                </label>
              );
            })}
          </div>

          <div className="rounded-xl border-2 border-black bg-[#FFFDF7] px-3.5 py-2.5 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-bold text-neutral-700">
                <span className="uppercase tracking-wide text-[10px] font-black text-neutral-500 mr-1.5">
                  Play time
                </span>
                <PollTimeDate
                  date={editingConfirmTime && confirmPlayAt ? confirmPlayAt : data.poll.playAt}
                  timeClassName="text-sm font-black text-black tabular-nums"
                  dateClassName="text-xs font-semibold text-neutral-500"
                />
              </p>
              <button
                type="button"
                onClick={() => {
                  if (editingConfirmTime) {
                    setConfirmPlayAt(toLocalDateTimeInput(data.poll.playAt));
                    setEditingConfirmTime(false);
                  } else {
                    setEditingConfirmTime(true);
                  }
                }}
                data-testid="toggle-confirm-time-button"
                className="shrink-0 text-xs font-black text-black underline decoration-2 underline-offset-2 hover:text-neutral-700 cursor-pointer"
              >
                {editingConfirmTime ? "Keep original" : "Change time"}
              </button>
            </div>

            {data.timeSuggestions.length > 0 && (
              <div className="space-y-1.5 pt-1 border-t border-neutral-200">
                <p className="text-[10px] font-black uppercase tracking-wide text-neutral-500">
                  Use a suggested time
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {data.timeSuggestions.map((ts) => (
                    <button
                      key={ts.id}
                      type="button"
                      onClick={() => {
                        setConfirmPlayAt(toLocalDateTimeInput(ts.proposedPlayAt));
                        setEditingConfirmTime(true);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg border-2 border-black bg-white hover:bg-[#fef08a] px-2.5 py-1 text-xs font-bold text-black shadow-[2px_2px_0px_0px_#000] active:translate-x-0.5 active:translate-y-0.5 cursor-pointer"
                    >
                      <PollTimeDate
                        date={ts.proposedPlayAt}
                        timeClassName="font-black text-black tabular-nums"
                        dateClassName="text-[11px] font-semibold text-neutral-600"
                      />
                      <span className="font-mono text-[11px] font-black text-neutral-700">
                        ({ts.voteCount})
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {editingConfirmTime && (
              <input
                id="confirm-play-at"
                type="datetime-local"
                aria-label="Adjusted play date and time"
                value={confirmPlayAt}
                onChange={(e) => setConfirmPlayAt(e.target.value)}
                data-testid="confirm-play-at-input"
                className="w-full rounded-xl border-2 border-black bg-white px-3 py-2 text-sm font-bold text-black focus:outline-none focus:ring-2 focus:ring-black"
              />
            )}
          </div>

          {sheetError && (
            <p role="alert" className="rounded-xl border-2 border-red-700 bg-red-50 px-3 py-2 text-xs font-bold text-red-800">
              {sheetError}
            </p>
          )}

          <div className="space-y-1.5">
            <button
              type="button"
              disabled={disabled || confirming || !confirmOptionId}
              onClick={handleConfirmAndNotify}
              data-testid="confirm-and-notify-button"
              className="w-full py-3 px-5 rounded-xl bg-black hover:bg-neutral-800 text-[#ccff00] border-2 border-black text-sm font-black shadow-[3px_3px_0px_0px_#000] active:translate-x-0.5 active:translate-y-0.5 transition-[transform,background-color,box-shadow] cursor-pointer disabled:opacity-50"
            >
              {confirming
                ? "Confirming..."
                : selectedConfirmOption
                  ? `Confirm ${selectedConfirmOption.courtName} & Notify`
                  : "Confirm & Notify"}
            </button>
            <p className="text-center text-[11px] font-bold text-neutral-600">
              Closes voting and alerts the group.
            </p>
          </div>
        </div>
      </BottomSheet>
    </>
  );
}
