"use client";

import React, { useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import type { CourtPollType } from "@/lib/polls/types";
import {
  buildInitialPollFormDefaults,
  type CourtOptionDraft,
  type LastPollDefaults,
} from "@/lib/polls/defaults";

interface AudienceOption {
  readonly accountId: string;
  readonly name: string;
  readonly username: string | null;
}

const emptySubscribe = () => () => {};

const OPTION_BOX_COLORS = [
  "bg-[#E8F4FD]",
  "bg-[#FEF7C3]",
  "bg-[#ECFCCB]",
  "bg-[#F3E8FF]",
] as const;

export function CreatePollForm({
  groupId,
  groupName,
  hostAccountId,
  members,
  lastPoll = null,
  pollType = "vote",
}: {
  groupId: string;
  groupName: string;
  hostAccountId: string;
  members: readonly AudienceOption[];
  lastPoll?: LastPollDefaults | null;
  pollType?: CourtPollType;
}) {
  const router = useRouter();
  const mounted = useSyncExternalStore(emptySubscribe, () => true, () => false);
  const [initialDefaults] = useState(() => buildInitialPollFormDefaults(lastPoll));

  const [title, setTitle] = useState(initialDefaults.title);
  const [playAt, setPlayAt] = useState(initialDefaults.playAt);
  const [votingDeadline, setVotingDeadline] = useState(initialDefaults.votingDeadline);
  const [options, setOptions] = useState<CourtOptionDraft[]>(initialDefaults.options);
  const [showPrefilledHint, setShowPrefilledHint] = useState(initialDefaults.prefilledFromLastPoll);
  const [inviteMode, setInviteMode] = useState<"everyone" | "specific">("everyone");
  const [selectedAudience, setSelectedAudience] = useState<string[]>(() =>
    members.map((m) => m.accountId),
  );
  const [submittingMode, setSubmittingMode] = useState<"draft" | "publish" | null>(null);
  const [error, setError] = useState<string | null>(null);

  const isOpenSignup = pollType === "open_signup";
  const minOptions = isOpenSignup ? 1 : 2;
  const requiredOptionsFilled =
    options.length >= minOptions &&
    options
      .slice(0, Math.min(2, options.length))
      .every((opt) => opt.courtName.trim().length > 0);
  const canAddMoreOptions = requiredOptionsFilled && options.length < 12;

  function updateOption(index: number, field: keyof CourtOptionDraft, value: string) {
    setOptions((prev) =>
      prev.map((opt, idx) => (idx === index ? { ...opt, [field]: value } : opt)),
    );
  }

  function addOption() {
    setOptions((prev) => [
      ...prev,
      {
        courtName: "",
        mapUrl: "",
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
        mapUrl: o.mapUrl.trim() || null,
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
          mapUrl: opt.mapUrl,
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
      requestBody = {
        groupId,
        pollType: "vote",
        title: title.trim() || null,
        playAt: playDate.toISOString(),
        votingDeadline: deadlineDate.toISOString(),
        options: cleanedOptions.map(({ courtName, mapUrl }) => ({ courtName, mapUrl })),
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
      <section className="rounded-2xl border-[3px] border-black bg-[#FFFDF7] p-5 space-y-4">
        <div>
          <label htmlFor="poll-title" className="block text-xs font-black uppercase text-neutral-700 mb-1">
            Session label (optional)
          </label>
          <input
            id="poll-title"
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={isOpenSignup ? `${groupName} open signup` : `${groupName} court poll`}
            maxLength={120}
            className="w-full rounded-xl border-2 border-black bg-white px-3.5 py-2.5 text-sm font-bold text-black focus:outline-none focus:ring-2 focus:ring-black"
          />
        </div>

        {!isOpenSignup && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="rounded-xl border-2 border-black bg-[#E8F4FD] p-3">
              <label htmlFor="poll-play-at" className="block text-xs font-black uppercase text-neutral-700 mb-1.5">
                Proposed play date &amp; time
              </label>
              <input
                id="poll-play-at"
                type="datetime-local"
                required
                value={playAt}
                onChange={(e) => setPlayAt(e.target.value)}
                className="w-full rounded-xl border-2 border-black bg-white px-3 py-2 text-sm font-bold text-black focus:outline-none focus:ring-2 focus:ring-black"
              />
            </div>
            <div className="rounded-xl border-2 border-black bg-[#FEF7C3] p-3">
              <label htmlFor="poll-deadline" className="block text-xs font-black uppercase text-neutral-700 mb-1.5">
                Voting deadline
              </label>
              <input
                id="poll-deadline"
                type="datetime-local"
                required
                value={votingDeadline}
                onChange={(e) => setVotingDeadline(e.target.value)}
                className="w-full rounded-xl border-2 border-black bg-white px-3 py-2 text-sm font-bold text-black focus:outline-none focus:ring-2 focus:ring-black"
              />
            </div>
          </div>
        )}
      </section>

      <section className="rounded-2xl border-[3px] border-black bg-[#FFFDF7] p-5 space-y-4">
        <h2 className="font-display text-xl font-black uppercase text-black">
          {isOpenSignup ? "Court & time slots" : "Court options"}
        </h2>

        {showPrefilledHint && (
          <div
            data-testid="prefilled-last-poll-hint"
            className="flex flex-wrap items-center justify-between gap-2 rounded-xl border-2 border-black bg-[#FEF7C3] px-3 py-2 text-xs font-bold text-black"
          >
            <span>Prefilled from your last poll. Edit or add courts as needed.</span>
            <button
              type="button"
              onClick={() => {
                setOptions(
                  isOpenSignup
                    ? [{ courtName: "", mapUrl: "", playAt }]
                    : [
                        { courtName: "", mapUrl: "", playAt },
                        { courtName: "", mapUrl: "", playAt },
                      ],
                );
                setShowPrefilledHint(false);
              }}
              className="underline font-black text-black hover:text-neutral-700 cursor-pointer"
            >
              Clear courts
            </button>
          </div>
        )}

        <div className="space-y-4">
          {options.map((option, index) => {
            const inputTint = OPTION_BOX_COLORS[index % OPTION_BOX_COLORS.length];
            return (
              <div
                key={index}
                className={index > 0 ? "border-t-2 border-dashed border-neutral-200 pt-4 space-y-2" : "space-y-2"}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-black uppercase text-neutral-700">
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
                <input
                  type="text"
                  required
                  aria-label={`Court ${index + 1} name`}
                  value={option.courtName}
                  onChange={(e) => updateOption(index, "courtName", e.target.value)}
                  placeholder="Court name (e.g. Riverfront Park)"
                  maxLength={120}
                  className={`w-full rounded-xl border-2 border-black ${inputTint} px-3 py-2 text-sm font-bold text-black focus:outline-none focus:ring-2 focus:ring-black`}
                />
                {isOpenSignup && (
                  <input
                    type="datetime-local"
                    required
                    aria-label={`Slot ${index + 1} date and time`}
                    value={option.playAt || playAt}
                    onChange={(e) => updateOption(index, "playAt", e.target.value)}
                    className={`w-full rounded-xl border-2 border-black ${inputTint} px-3 py-2 text-sm font-bold text-black focus:outline-none focus:ring-2 focus:ring-black`}
                  />
                )}
                <input
                  type="url"
                  aria-label={`Court ${index + 1} map link`}
                  value={option.mapUrl}
                  onChange={(e) => updateOption(index, "mapUrl", e.target.value)}
                  placeholder="Map link (optional, https://maps.google.com/...)"
                  maxLength={500}
                  className={`w-full rounded-xl border-2 border-black ${inputTint} px-3 py-2 text-xs font-bold text-neutral-800 focus:outline-none focus:ring-2 focus:ring-black`}
                />
              </div>
            );
          })}
        </div>

        {canAddMoreOptions && (
          <button
            type="button"
            onClick={addOption}
            data-testid="add-court-option-button"
            className="w-full py-2.5 px-4 rounded-xl border-2 border-black bg-white hover:bg-[#ccff00] text-sm font-black text-black shadow-[2px_2px_0px_0px_#000] active:translate-x-0.5 active:translate-y-0.5 transition-all cursor-pointer"
          >
            {isOpenSignup ? "+ Add another slot" : "+ Add another court"}
          </button>
        )}
      </section>

      <section className="rounded-2xl border-[3px] border-black bg-[#FFFDF7] p-5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-display text-xl font-black uppercase text-black">Invite</h2>
          {inviteMode === "specific" && (
            <span className="text-xs font-bold text-neutral-700">
              {selectedAudience.length} of {members.length} selected
            </span>
          )}
        </div>

        <div className="rounded-xl border-2 border-black bg-[#E8F4FD] p-3 space-y-3">
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              data-testid="invite-everyone-button"
              onClick={() => {
                setInviteMode("everyone");
                setSelectedAudience(members.map((m) => m.accountId));
              }}
              className={`rounded-xl border-2 border-black px-3 py-2 text-sm font-black transition-all cursor-pointer ${
                inviteMode === "everyone"
                  ? "bg-[#ccff00] text-black shadow-[2px_2px_0px_0px_#000]"
                  : "bg-white text-neutral-700 hover:bg-neutral-100"
              }`}
            >
              Everyone ({members.length})
            </button>
            <button
              type="button"
              data-testid="invite-specific-button"
              onClick={() => setInviteMode("specific")}
              className={`rounded-xl border-2 border-black px-3 py-2 text-sm font-black transition-all cursor-pointer ${
                inviteMode === "specific"
                  ? "bg-[#ccff00] text-black shadow-[2px_2px_0px_0px_#000]"
                  : "bg-white text-neutral-700 hover:bg-neutral-100"
              }`}
            >
              Pick players
            </button>
          </div>

          {inviteMode === "specific" && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {members.map((member) => {
                const isHostRow = member.accountId === hostAccountId;
                const checked = isHostRow || selectedAudience.includes(member.accountId);
                return (
                  <label
                    key={member.accountId}
                    className={`flex items-center gap-2.5 rounded-xl border-2 border-black px-3 py-2 text-sm font-bold ${
                      checked ? "bg-[#FEF7C3]" : "bg-white"
                    } ${isHostRow ? "opacity-80" : "cursor-pointer"}`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      disabled={isHostRow}
                      onChange={() => toggleAudienceMember(member.accountId)}
                      className="h-4 w-4 accent-black"
                    />
                    <span className="truncate text-black">
                      {member.name}
                      {isHostRow ? " (Host)" : ""}
                    </span>
                  </label>
                );
              })}
            </div>
          )}
        </div>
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
          className="flex-1 py-3.5 px-5 rounded-xl bg-[#ccff00] hover:bg-[#b8eb00] text-black border-2 border-black text-base font-black shadow-[4px_4px_0px_0px_#000] active:translate-x-0.5 active:translate-y-0.5 transition-all cursor-pointer disabled:opacity-50"
        >
          {submittingMode === "publish" ? "Publishing..." : "Publish & notify"}
        </button>
        <button
          type="button"
          disabled={submittingMode !== null}
          onClick={() => void submitPoll(false)}
          data-testid="save-poll-draft-button"
          className="py-3.5 px-5 rounded-xl bg-white hover:bg-neutral-100 text-black border-2 border-black text-sm font-bold shadow-[2px_2px_0px_0px_#000] active:translate-x-0.5 active:translate-y-0.5 transition-all cursor-pointer disabled:opacity-50"
        >
          {submittingMode === "draft" ? "Saving..." : "Save as draft"}
        </button>
      </div>
    </form>
  );
}
