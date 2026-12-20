"use client";

import React, { useMemo, useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import type { CourtPollType, SavedGroupCourt } from "@/lib/polls/types";
import {
  buildInitialPollFormDefaults,
  type CourtOptionDraft,
  type LastPollDefaults,
} from "@/lib/polls/defaults";
import {
  CourtLocationAutocomplete,
  type CourtLocationValue,
} from "./court-location-autocomplete";
import { useViewerLocation } from "./use-viewer-location";
import { usePollWeather, type WeatherQueryItem } from "./use-poll-weather";

interface AudienceOption {
  readonly accountId: string;
  readonly name: string;
  readonly username: string | null;
}

const emptySubscribe = () => () => {};

export function CreatePollForm({
  groupId,
  groupName,
  hostAccountId,
  members,
  lastPoll = null,
  savedCourts = [],
  pollType = "vote",
}: {
  groupId: string;
  groupName: string;
  hostAccountId: string;
  members: readonly AudienceOption[];
  lastPoll?: LastPollDefaults | null;
  savedCourts?: readonly SavedGroupCourt[];
  pollType?: CourtPollType;
}) {
  const router = useRouter();
  const mounted = useSyncExternalStore(emptySubscribe, () => true, () => false);
  const viewerCoords = useViewerLocation();
  const [initialDefaults] = useState(() => buildInitialPollFormDefaults(lastPoll));

  const [title, setTitle] = useState(initialDefaults.title);
  const [playAt, setPlayAt] = useState(initialDefaults.playAt);
  const [votingDeadline, setVotingDeadline] = useState(initialDefaults.votingDeadline);
  const [differentTimePerCourt, setDifferentTimePerCourt] = useState(false);
  const [options, setOptions] = useState<CourtOptionDraft[]>(initialDefaults.options);
  const [inviteMode, setInviteMode] = useState<"everyone" | "specific">("everyone");
  const [selectedAudience, setSelectedAudience] = useState<string[]>(() =>
    members.map((m) => m.accountId),
  );
  const [submittingMode, setSubmittingMode] = useState<"draft" | "publish" | null>(null);
  const [error, setError] = useState<string | null>(null);

  const isOpenSignup = pollType === "open_signup";
  const showPerOptionTime = isOpenSignup || differentTimePerCourt;
  const minOptions = isOpenSignup ? 1 : 2;
  const canAddMoreOptions = options.length < 12;

  const weatherQueries = useMemo<WeatherQueryItem[]>(() => {
    const items: WeatherQueryItem[] = [];
    options.forEach((opt, index) => {
      if (opt.latitude === null || opt.longitude === null) return;
      const rawTime = showPerOptionTime ? opt.playAt || playAt : playAt;
      const parsed = rawTime ? new Date(rawTime) : null;
      if (!parsed || Number.isNaN(parsed.getTime())) return;
      items.push({
        key: String(index),
        latitude: opt.latitude,
        longitude: opt.longitude,
        playAt: parsed.toISOString(),
      });
    });
    return items;
  }, [options, playAt, showPerOptionTime]);

  const weatherForecasts = usePollWeather(weatherQueries);

  function updateOptionLocation(index: number, location: CourtLocationValue) {
    setOptions((prev) =>
      prev.map((opt, idx) =>
        idx === index
          ? {
              ...opt,
              courtName: location.courtName,
              address: location.address,
              latitude: location.latitude,
              longitude: location.longitude,
            }
          : opt,
      ),
    );
  }

  function updateOptionPlayAt(index: number, value: string) {
    setOptions((prev) =>
      prev.map((opt, idx) => (idx === index ? { ...opt, playAt: value } : opt)),
    );
  }

  function addOption() {
    setOptions((prev) => [
      ...prev,
      {
        courtName: "",
        address: null,
        latitude: null,
        longitude: null,
        playAt: prev.at(-1)?.playAt || playAt,
      },
    ]);
  }

  function removeOption(index: number) {
    if (options.length <= minOptions) return;
    setOptions((prev) => prev.filter((_, idx) => idx !== index));
  }

  function toggleAudienceMember(accountId: string) {
    if (accountId === hostAccountId) return;
    setSelectedAudience((prev) =>
      prev.includes(accountId) ? prev.filter((id) => id !== accountId) : [...prev, accountId],
    );
  }

  async function submitPoll(publishImmediately: boolean) {
    setError(null);

    const cleanedOptions = options
      .map((o) => ({
        courtName: o.courtName.trim(),
        address: o.address,
        latitude: o.latitude,
        longitude: o.longitude,
        rawPlayAt: o.playAt || playAt,
      }))
      .filter((o) => o.courtName.length > 0);

    if (cleanedOptions.length < minOptions) {
      setError(
        isOpenSignup
          ? "Add at least one court & time slot."
          : "Add at least two court options.",
      );
      return;
    }

    const audienceIds =
      inviteMode === "everyone"
        ? Array.from(new Set([...members.map((m) => m.accountId), hostAccountId]))
        : Array.from(new Set([...selectedAudience, hostAccountId]));

    let requestBody: Record<string, unknown>;
    const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || undefined;

    if (isOpenSignup) {
      const slotOptions = [];
      for (const opt of cleanedOptions) {
        const slotDate = new Date(opt.rawPlayAt);
        if (Number.isNaN(slotDate.getTime())) {
          setError(`Enter a valid date and time for ${opt.courtName}.`);
          return;
        }
        slotOptions.push({
          courtName: opt.courtName,
          address: opt.address,
          latitude: opt.latitude,
          longitude: opt.longitude,
          playAt: slotDate.toISOString(),
        });
      }
      requestBody = {
        groupId,
        pollType: "open_signup",
        title: title.trim() || null,
        options: slotOptions,
        audienceAccountIds: audienceIds,
        publishImmediately,
        timeZone,
      };
    } else {
      const playDate = new Date(playAt);
      const deadlineDate = new Date(votingDeadline);

      if (Number.isNaN(playDate.getTime()) || Number.isNaN(deadlineDate.getTime())) {
        setError("Enter both a valid play time and voting deadline.");
        return;
      }
      if (deadlineDate.getTime() >= playDate.getTime()) {
        setError("Voting deadline must be before play starts.");
        return;
      }

      const voteOptions = [];
      for (const opt of cleanedOptions) {
        let optPlayAtIso: string | undefined;
        if (differentTimePerCourt) {
          const optDate = new Date(opt.rawPlayAt);
          if (Number.isNaN(optDate.getTime())) {
            setError(`Enter a valid date and time for ${opt.courtName}.`);
            return;
          }
          optPlayAtIso = optDate.toISOString();
        }
        voteOptions.push({
          courtName: opt.courtName,
          address: opt.address,
          latitude: opt.latitude,
          longitude: opt.longitude,
          ...(optPlayAtIso ? { playAt: optPlayAtIso } : {}),
        });
      }

      requestBody = {
        groupId,
        pollType: "vote",
        title: title.trim() || null,
        playAt: playDate.toISOString(),
        votingDeadline: deadlineDate.toISOString(),
        options: voteOptions,
        audienceAccountIds: audienceIds,
        publishImmediately,
        timeZone,
      };
    }

    setSubmittingMode(publishImmediately ? "publish" : "draft");
    try {
      const response = await fetch("/api/polls", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(requestBody),
      });
      const data = (await response.json().catch(() => ({}))) as {
        error?: string;
        poll?: { poll: { id: string } };
      };
      if (!response.ok || !data.poll?.poll?.id) {
        setError(data.error || "Could not create court poll.");
        return;
      }
      router.push(`/g/${groupId}/polls/${data.poll.poll.id}`);
      router.refresh();
    } catch {
      setError("Network error while creating court poll.");
    } finally {
      setSubmittingMode(null);
    }
  }

  return (
    <form
      data-hydrated={mounted ? "true" : "false"}
      onSubmit={(e) => {
        e.preventDefault();
        void submitPoll(true);
      }}
      className="space-y-6"
    >
      {/* Details Card */}
      <section className="rounded-2xl border-2 border-black bg-[#FFFDF7] p-5 space-y-4">
        <div>
          <label htmlFor="poll-title" className="block text-xs font-black uppercase tracking-wide text-neutral-800 mb-1.5">
            Session label (optional)
          </label>
          <input
            id="poll-title"
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={groupName}
            maxLength={120}
            className="w-full rounded-xl border-2 border-black bg-white px-4 py-3 text-sm font-bold text-black placeholder:font-semibold placeholder:text-neutral-500 focus:outline-none focus:ring-2 focus:ring-black"
          />
        </div>

        {!isOpenSignup && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="min-w-0">
              <label htmlFor="poll-play-at" className="block text-xs font-black uppercase tracking-wide text-neutral-800 mb-1.5">
                {differentTimePerCourt ? "Default play date & time" : "Proposed play date & time"}
              </label>
              <input
                id="poll-play-at"
                type="datetime-local"
                required
                value={playAt}
                onChange={(e) => setPlayAt(e.target.value)}
                className="w-full rounded-xl border-2 border-black bg-white px-3 sm:px-4 py-3 text-sm font-bold text-black focus:outline-none focus:ring-2 focus:ring-black"
              />
            </div>
            <div className="min-w-0">
              <label htmlFor="poll-deadline" className="block text-xs font-black uppercase tracking-wide text-neutral-800 mb-1.5">
                Voting deadline
              </label>
              <input
                id="poll-deadline"
                type="datetime-local"
                required
                value={votingDeadline}
                onChange={(e) => setVotingDeadline(e.target.value)}
                className="w-full rounded-xl border-2 border-black bg-white px-3 sm:px-4 py-3 text-sm font-bold text-black focus:outline-none focus:ring-2 focus:ring-black"
              />
            </div>
          </div>
        )}
      </section>

      {/* Court Options Card */}
      <section className="rounded-2xl border-2 border-black bg-[#FFFDF7] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-display text-xl font-black uppercase text-black">
            {isOpenSignup ? "Court & time slots" : "Court options"}
          </h2>

          {!isOpenSignup && (
            <label className="inline-flex items-center gap-2.5 cursor-pointer select-none">
              <span className="text-xs font-bold text-neutral-700">Different time per court</span>
              <button
                type="button"
                role="switch"
                aria-checked={differentTimePerCourt}
                aria-label="Different time per court"
                data-testid="different-time-per-court-toggle"
                onClick={() => setDifferentTimePerCourt((prev) => !prev)}
                className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border-2 border-black transition-colors cursor-pointer before:absolute before:-inset-y-2.5 before:-inset-x-1 before:content-[''] ${
                  differentTimePerCourt ? "bg-[#ccff00]" : "bg-neutral-200"
                }`}
              >
                <span
                  aria-hidden="true"
                  className={`inline-block h-4 w-4 rounded-full bg-black transition-transform ${
                    differentTimePerCourt ? "translate-x-5" : "translate-x-0.5"
                  }`}
                />
              </button>
            </label>
          )}
        </div>

        <div className="space-y-4">
          {options.map((option, index) => (
            <div
              key={index}
              className={index > 0 ? "border-t border-neutral-200 pt-4 space-y-2.5" : "space-y-2.5"}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-black uppercase tracking-wide text-neutral-800">
                  {isOpenSignup ? `Slot ${index + 1}` : `Option ${index + 1}`}
                </span>
                {options.length > minOptions && (
                  <button
                    type="button"
                    onClick={() => removeOption(index)}
                    className="text-xs font-black text-red-700 hover:underline cursor-pointer"
                  >
                    Remove
                  </button>
                )}
              </div>
              <CourtLocationAutocomplete
                value={{
                  courtName: option.courtName,
                  address: option.address,
                  latitude: option.latitude,
                  longitude: option.longitude,
                }}
                onChange={(next) => updateOptionLocation(index, next)}
                ariaLabel={`Court ${index + 1} name`}
                required
                placeholder="Search court, park, or address..."
                viewerCoords={viewerCoords}
                savedCourts={savedCourts}
                forecast={weatherForecasts[String(index)] ?? null}
              />
              {showPerOptionTime && (
                <input
                  type="datetime-local"
                  required
                  aria-label={`Slot ${index + 1} date and time`}
                  value={option.playAt || playAt}
                  onChange={(e) => updateOptionPlayAt(index, e.target.value)}
                  className="w-full rounded-xl border-2 border-black bg-white px-3 sm:px-4 py-3 text-sm font-bold text-black focus:outline-none focus:ring-2 focus:ring-black"
                />
              )}
            </div>
          ))}
        </div>

        {canAddMoreOptions && (
          <button
            type="button"
            onClick={addOption}
            data-testid="add-court-option-button"
            className="w-full py-3 px-4 rounded-xl border-2 border-black bg-white hover:bg-neutral-50 text-sm font-black text-black shadow-[2px_2px_0px_0px_#000] active:translate-x-0.5 active:translate-y-0.5 transition-[transform,background-color,box-shadow,border-color,color,opacity] cursor-pointer"
          >
            {isOpenSignup ? "+ Add slot" : "+ Add option"}
          </button>
        )}
      </section>

      {/* Invite — directly on canvas, segmented pill toggle */}
      <section className="space-y-3">
        <h2 className="font-display text-xl font-black uppercase text-black">Invite</h2>

        <div className="grid grid-cols-2 gap-1 rounded-2xl border-2 border-black bg-white p-1.5 shadow-[3px_3px_0px_0px_#000]">
          <button
            type="button"
            data-testid="invite-everyone-button"
            onClick={() => {
              setInviteMode("everyone");
              setSelectedAudience(members.map((m) => m.accountId));
            }}
            className={`rounded-xl py-2.5 px-3 text-sm font-black transition-[transform,background-color,box-shadow,border-color,color,opacity] cursor-pointer ${
              inviteMode === "everyone"
                ? "bg-[#ccff00] text-black border-2 border-black"
                : "bg-transparent text-neutral-600 hover:text-black border-2 border-transparent"
            }`}
          >
            Everyone ({members.length})
          </button>
          <button
            type="button"
            data-testid="invite-specific-button"
            onClick={() => setInviteMode("specific")}
            className={`rounded-xl py-2.5 px-3 text-sm font-black transition-[transform,background-color,box-shadow,border-color,color,opacity] cursor-pointer ${
              inviteMode === "specific"
                ? "bg-[#ccff00] text-black border-2 border-black"
                : "bg-transparent text-neutral-600 hover:text-black border-2 border-transparent"
            }`}
          >
            Pick players
          </button>
        </div>

        {inviteMode === "specific" && (() => {
          const allSelected = members.every(
            (m) => m.accountId === hostAccountId || selectedAudience.includes(m.accountId),
          );
          const selectedCount = members.filter(
            (m) => m.accountId === hostAccountId || selectedAudience.includes(m.accountId),
          ).length;

          return (
            <div className="rounded-2xl border-2 border-black bg-[#FFFDF7] p-4 sm:p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-black uppercase tracking-wide text-neutral-700">
                  Select players ({selectedCount}/{members.length})
                </span>
                <button
                  type="button"
                  data-testid="toggle-select-all-players-button"
                  onClick={() => {
                    if (allSelected) {
                      setSelectedAudience([hostAccountId]);
                    } else {
                      setSelectedAudience(members.map((m) => m.accountId));
                    }
                  }}
                  className="text-xs font-black text-black underline underline-offset-2 hover:text-neutral-700 cursor-pointer"
                >
                  {allSelected ? "Clear all" : "Select all"}
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {members.map((member) => {
                  const isHostRow = member.accountId === hostAccountId;
                  const checked = isHostRow || selectedAudience.includes(member.accountId);
                  return (
                    <label
                      key={member.accountId}
                      className={`flex items-center gap-3 rounded-xl border-2 px-3.5 py-2.5 text-sm font-bold transition-colors ${
                        checked
                          ? "border-black bg-[#ECFCCB]"
                          : "border-neutral-200 bg-[#FAFAF8] hover:border-neutral-400"
                      } ${isHostRow ? "opacity-80" : "cursor-pointer"}`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        disabled={isHostRow}
                        onChange={() => toggleAudienceMember(member.accountId)}
                        className="h-4 w-4 rounded accent-black shrink-0"
                      />
                      <span className="truncate text-black">
                        {member.name}
                        {isHostRow ? " (You)" : ""}
                      </span>
                    </label>
                  );
                })}
              </div>
            </div>
          );
        })()}
      </section>

      {error && (
        <p role="alert" className="rounded-xl border-2 border-red-700 bg-red-50 px-4 py-3 text-sm font-bold text-red-800">
          {error}
        </p>
      )}

      <div className="flex flex-col sm:flex-row gap-3">
        <button
          type="submit"
          disabled={submittingMode !== null}
          data-testid="publish-and-notify-button"
          className="flex-1 py-3.5 px-5 rounded-xl bg-[#ccff00] hover:bg-[#b8eb00] text-black border-2 border-black text-base font-black shadow-[4px_4px_0px_0px_#000] active:translate-x-0.5 active:translate-y-0.5 transition-[transform,background-color,box-shadow,border-color,color,opacity] cursor-pointer disabled:opacity-50"
        >
          {submittingMode === "publish" ? "Publishing..." : "Publish & notify"}
        </button>
        <button
          type="button"
          disabled={submittingMode !== null}
          onClick={() => void submitPoll(false)}
          data-testid="save-poll-draft-button"
          className="py-3.5 px-5 rounded-xl bg-white hover:bg-neutral-100 text-black border-2 border-black text-sm font-bold shadow-[2px_2px_0px_0px_#000] active:translate-x-0.5 active:translate-y-0.5 transition-[transform,background-color,box-shadow,border-color,color,opacity] cursor-pointer disabled:opacity-50"
        >
          {submittingMode === "draft" ? "Saving..." : "Save as draft"}
        </button>
      </div>
    </form>
  );
}
