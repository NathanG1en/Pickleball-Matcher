"use client";

import React, { useMemo, useState } from "react";
import { CalendarIcon, XIcon } from "@/components/ui/icons";
import type { SerializedCourtPollDetails } from "@/lib/polls/types";
import { getBrowserTimeZone } from "./poll-client-utils";
import { PollTimeDate } from "./poll-time-date";

function toLocalDateKey(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function toLocalTimeValue(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function buildRelativeDayOptions(anchorDateIso: string): { value: string; label: string }[] {
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const options: { value: string; label: string }[] = [];
  const seen = new Set<string>();

  const formatLabel = (d: Date, diffDays: number) => {
    if (diffDays === 0) return "Today";
    if (diffDays === 1) return "Tomorrow";
    return new Intl.DateTimeFormat("en-US", {
      weekday: "short",
      month: "short",
      day: "numeric",
    }).format(d);
  };

  for (let i = 0; i <= 14; i += 1) {
    const d = new Date(today);
    d.setDate(today.getDate() + i);
    const value = toLocalDateKey(d);
    seen.add(value);
    options.push({ value, label: formatLabel(d, i) });
  }

  const anchor = new Date(anchorDateIso);
  if (!Number.isNaN(anchor.getTime())) {
    const anchorMidnight = new Date(anchor.getFullYear(), anchor.getMonth(), anchor.getDate());
    const anchorKey = toLocalDateKey(anchorMidnight);
    if (!seen.has(anchorKey)) {
      const diffDays = Math.round((anchorMidnight.getTime() - today.getTime()) / 86_400_000);
      options.push({ value: anchorKey, label: formatLabel(anchorMidnight, diffDays) });
      options.sort((a, b) => a.value.localeCompare(b.value));
    }
  }

  return options;
}

export function AlternateTimesSection({
  pollId,
  playAt,
  status,
  isVotingOpen,
  canInteract,
  timeSuggestions,
  disabled,
  onPollUpdated,
  onError,
  onClearFeedback,
}: {
  pollId: string;
  playAt: string;
  status: SerializedCourtPollDetails["poll"]["status"];
  isVotingOpen: boolean;
  canInteract: boolean;
  timeSuggestions: SerializedCourtPollDetails["timeSuggestions"];
  disabled: boolean;
  onPollUpdated: (poll: SerializedCourtPollDetails) => void;
  onError: (message: string | null) => void;
  onClearFeedback: () => void;
}) {
  const [showSuggestTimeForm, setShowSuggestTimeForm] = useState(false);
  const [suggestTimeClock, setSuggestTimeClock] = useState(() => {
    const d = new Date(playAt);
    return Number.isNaN(d.getTime()) ? "19:00" : toLocalTimeValue(new Date(d.getTime() + 60 * 60 * 1000));
  });
  const [suggestTimeDate, setSuggestTimeDate] = useState(() => {
    const d = new Date(playAt);
    return Number.isNaN(d.getTime()) ? toLocalDateKey(new Date()) : toLocalDateKey(d);
  });
  const [busyAction, setBusyAction] = useState<"suggestTime" | "voteTime" | "deleteTime" | null>(null);

  const relativeDayOptions = useMemo(() => buildRelativeDayOptions(playAt), [playAt]);
  const isBusy = disabled || busyAction !== null;

  function openSuggestTimeForm() {
    onError(null);
    const base = new Date(playAt);
    const nextHour = Number.isNaN(base.getTime())
      ? new Date()
      : new Date(base.getTime() + 60 * 60 * 1000);
    setSuggestTimeClock(toLocalTimeValue(nextHour));
    setSuggestTimeDate(toLocalDateKey(nextHour));
    setShowSuggestTimeForm(true);
  }

  async function handleSuggestTime(event?: React.FormEvent) {
    event?.preventDefault();
    onError(null);
    onClearFeedback();
    const combined = `${suggestTimeDate}T${suggestTimeClock}`;
    const parsed = suggestTimeDate && suggestTimeClock ? new Date(combined) : null;
    if (!parsed || Number.isNaN(parsed.getTime())) {
      onError("Enter a valid date and time.");
      return;
    }
    setBusyAction("suggestTime");
    try {
      const response = await fetch(`/api/polls/${pollId}/time-suggestions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          playAt: parsed.toISOString(),
          timeZone: getBrowserTimeZone(),
        }),
      });
      const payload = (await response.json().catch(() => ({}))) as {
        error?: string;
        poll?: SerializedCourtPollDetails;
      };
      if (!response.ok || !payload.poll) {
        onError(payload.error || "Could not suggest a new time.");
        return;
      }
      onPollUpdated(payload.poll);
      setShowSuggestTimeForm(false);
    } catch {
      onError("Network error while suggesting a new time.");
    } finally {
      setBusyAction(null);
    }
  }

  async function handleToggleTimeVote(suggestionId: string) {
    if (!isVotingOpen || !canInteract || isBusy) return;
    onError(null);
    onClearFeedback();
    setBusyAction("voteTime");
    try {
      const response = await fetch(`/api/polls/${pollId}/time-suggestions/${suggestionId}/vote`, {
        method: "POST",
      });
      const payload = (await response.json().catch(() => ({}))) as {
        error?: string;
        poll?: SerializedCourtPollDetails;
      };
      if (!response.ok || !payload.poll) {
        onError(payload.error || "Could not update time vote.");
        return;
      }
      onPollUpdated(payload.poll);
    } catch {
      onError("Network error while updating time vote.");
    } finally {
      setBusyAction(null);
    }
  }

  async function handleDeleteTimeSuggestion(suggestionId: string) {
    if (!isVotingOpen || isBusy) return;
    onError(null);
    onClearFeedback();
    setBusyAction("deleteTime");
    try {
      const response = await fetch(`/api/polls/${pollId}/time-suggestions/${suggestionId}`, {
        method: "DELETE",
      });
      const payload = (await response.json().catch(() => ({}))) as {
        error?: string;
        poll?: SerializedCourtPollDetails;
      };
      if (!response.ok || !payload.poll) {
        onError(payload.error || "Could not remove suggested time.");
        return;
      }
      onPollUpdated(payload.poll);
    } catch {
      onError("Network error while removing suggested time.");
    } finally {
      setBusyAction(null);
    }
  }

  return (
    <>
      {(timeSuggestions.length > 0 || showSuggestTimeForm) && (
        <div
          data-testid="suggested-times-list"
          className="border-t border-neutral-200 pt-3.5 space-y-2.5"
        >
          {timeSuggestions.length > 0 && (
            <>
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-black uppercase tracking-wide text-neutral-500">
                  Alternate times
                </p>
                {status !== "draft" && isVotingOpen && canInteract && !showSuggestTimeForm && (
                  <button
                    type="button"
                    onClick={openSuggestTimeForm}
                    data-testid="suggest-new-time-button"
                    className="text-sm font-black text-black hover:underline cursor-pointer"
                  >
                    + Suggest time
                  </button>
                )}
              </div>

              <div className="space-y-2">
                {timeSuggestions.map((suggestion) => {
                  const canVoteTime = isVotingOpen && canInteract;
                  return (
                    <div
                      key={suggestion.id}
                      data-testid={`time-suggestion-${suggestion.id}`}
                      className="flex items-center justify-between gap-3 rounded-2xl bg-[#F6F5EE] px-4 py-3"
                    >
                      <div className="min-w-0">
                        <p className="leading-snug">
                          <PollTimeDate
                            date={suggestion.proposedPlayAt}
                            timeClassName="text-base font-black text-black tabular-nums"
                            dateClassName="text-base font-bold text-neutral-500"
                          />
                        </p>
                        <p className="mt-0.5 text-xs font-semibold text-neutral-500 truncate">
                          Suggested by {suggestion.suggestedByName}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {canVoteTime ? (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleToggleTimeVote(suggestion.id)}
                            aria-pressed={suggestion.votedByMe}
                            aria-label={`Vote for suggested time (${suggestion.voteCount} ${suggestion.voteCount === 1 ? "vote" : "votes"})`}
                            data-testid={`vote-time-suggestion-${suggestion.id}`}
                            className={`shrink-0 rounded-full border-2 border-black px-3.5 py-1 font-mono text-xs font-black uppercase tabular-nums shadow-[2px_2px_0px_0px_#000] active:translate-x-0.5 active:translate-y-0.5 transition-[transform,background-color,box-shadow,color] cursor-pointer disabled:opacity-50 ${
                              suggestion.votedByMe
                                ? "bg-[#ccff00] text-black"
                                : "bg-white text-black hover:bg-neutral-100"
                            }`}
                          >
                            {suggestion.voteCount}{" "}
                            {suggestion.voteCount === 1 ? "vote" : "votes"}
                          </button>
                        ) : (
                          <span className="shrink-0 rounded-full border border-neutral-300 bg-white px-3.5 py-1 font-mono text-xs font-black uppercase text-neutral-700 tabular-nums">
                            {suggestion.voteCount}{" "}
                            {suggestion.voteCount === 1 ? "vote" : "votes"}
                          </span>
                        )}
                        {isVotingOpen && suggestion.suggestedByMe && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleDeleteTimeSuggestion(suggestion.id)}
                            aria-label="Remove suggested time"
                            title="Remove suggested time"
                            data-testid={`delete-time-suggestion-${suggestion.id}`}
                            className="inline-flex h-7 w-7 items-center justify-center rounded-full text-neutral-500 hover:bg-neutral-200 hover:text-black transition-colors cursor-pointer disabled:opacity-50"
                          >
                            <XIcon className="h-3.5 w-3.5 stroke-[2.5]" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )}

          {showSuggestTimeForm && (
            <form
              onSubmit={handleSuggestTime}
              data-testid="suggest-time-inline-form"
              className="rounded-2xl bg-[#F6F5EE] p-3.5 space-y-3"
            >
              <div className="grid grid-cols-2 gap-2.5">
                <input
                  type="time"
                  required
                  aria-label="Suggested play time"
                  value={suggestTimeClock}
                  onChange={(e) => setSuggestTimeClock(e.target.value)}
                  data-testid="suggest-new-time-clock-input"
                  className="w-full rounded-xl border-2 border-black bg-white px-3.5 py-2.5 text-sm font-black text-black tabular-nums focus:outline-none focus:ring-2 focus:ring-black"
                />
                <select
                  aria-label="Suggested play day"
                  value={suggestTimeDate}
                  onChange={(e) => setSuggestTimeDate(e.target.value)}
                  data-testid="suggest-new-time-day-select"
                  className="w-full rounded-xl border-2 border-black bg-white px-3.5 py-2.5 text-sm font-black text-black focus:outline-none focus:ring-2 focus:ring-black cursor-pointer"
                >
                  {relativeDayOptions.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-center justify-end gap-4">
                <button
                  type="button"
                  disabled={busyAction === "suggestTime"}
                  onClick={() => setShowSuggestTimeForm(false)}
                  className="text-sm font-bold text-neutral-500 hover:text-black cursor-pointer disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isBusy}
                  data-testid="submit-suggest-time-button"
                  className="rounded-xl bg-black hover:bg-neutral-800 px-4 py-2 text-sm font-black text-[#ccff00] transition-colors cursor-pointer disabled:opacity-50"
                >
                  {busyAction === "suggestTime" ? "Adding..." : "Add time"}
                </button>
              </div>
            </form>
          )}
        </div>
      )}

      {status !== "draft" &&
        isVotingOpen &&
        canInteract &&
        timeSuggestions.length === 0 &&
        !showSuggestTimeForm && (
          <button
            type="button"
            onClick={openSuggestTimeForm}
            data-testid="suggest-new-time-button"
            className="inline-flex w-full items-center justify-center gap-2 py-2.5 px-4 rounded-xl border-2 border-black bg-white hover:bg-neutral-100 text-sm font-bold text-black shadow-[2px_2px_0px_0px_#000] active:translate-x-0.5 active:translate-y-0.5 transition-[transform,background-color,box-shadow] cursor-pointer"
          >
            <CalendarIcon className="w-4 h-4 shrink-0 stroke-[2.5]" />
            <span>Suggest new time</span>
          </button>
        )}
    </>
  );
}
