"use client";

import React, { useMemo, useState, useSyncExternalStore } from "react";
import type {
  CourtPollVoter,
  NotificationDispatchSummary,
  SavedGroupCourt,
  SerializedCourtPollDetails,
} from "@/lib/polls/types";
import { CheckIcon, MapPinIcon } from "@/components/ui/icons";
import {
  buildExternalMapUrl,
  formatDistanceMiles,
  haversineDistanceMiles,
  isApplePlatform,
} from "@/lib/polls/location";
import { ConfirmVenueSheet } from "./confirm-venue-sheet";
import {
  buildWeatherQueryItems,
  formatNotificationSummary,
  getBrowserTimeZone,
} from "./poll-client-utils";
import { PollHeaderCard } from "./poll-header-card";
import { PollTimeDate } from "./poll-time-date";
import { SuggestCourtForm } from "./suggest-court-form";
import { usePollWeather } from "./use-poll-weather";
import { useViewerLocation } from "./use-viewer-location";
import { VoterAvatarStack, VoterListSheet } from "./voter-avatar-stack";
import { WeatherPill } from "./weather-pill";

const emptySubscribe = () => () => {};

export function CourtPollClient({
  initialPoll,
  groupName,
  isHost,
  canDelete = false,
  inAudience,
  initialPushEnabled,
  savedCourts = [],
  currentAccountId = null,
  currentVoter = null,
}: {
  initialPoll: SerializedCourtPollDetails;
  groupName: string;
  isHost: boolean;
  canDelete?: boolean;
  inAudience: boolean;
  initialPushEnabled: boolean;
  savedCourts?: readonly SavedGroupCourt[];
  currentAccountId?: string | null;
  currentVoter?: CourtPollVoter | null;
}) {
  const mounted = useSyncExternalStore(emptySubscribe, () => true, () => false);
  const viewerCoords = useViewerLocation();
  const preferAppleMaps = mounted ? isApplePlatform() : false;
  const [data, setData] = useState<SerializedCourtPollDetails>(initialPoll);
  const [selectedOptionIds, setSelectedOptionIds] = useState<string[]>(() =>
    initialPoll.myResponse && !initialPoll.myResponse.cantMakeIt
      ? [...initialPoll.myResponse.selectedOptionIds]
      : [],
  );
  const [cantMakeIt, setCantMakeIt] = useState<boolean>(() =>
    Boolean(initialPoll.myResponse?.cantMakeIt),
  );
  const [voterSheetTarget, setVoterSheetTarget] = useState<
    { kind: "option"; optionId: string } | { kind: "cantMakeIt" } | null
  >(null);
  const [busyAction, setBusyAction] = useState<"vote" | "publish" | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const isOpenSignup = data.poll.pollType === "open_signup";
  const canPublishDraft = isHost || (isOpenSignup && canDelete);

  function getProjectedVoters(
    savedVoters: readonly CourtPollVoter[],
    isSelected: boolean,
  ): readonly CourtPollVoter[] {
    if (!data.isVotingOpen || !currentVoter) {
      return savedVoters;
    }
    const others = savedVoters.filter((v) => v.accountId !== currentVoter.accountId);
    return isSelected ? [currentVoter, ...others] : others;
  }

  const projectedCantMakeItVoters = getProjectedVoters(data.cantMakeItVoters, cantMakeIt);
  const projectedCantMakeItCount = projectedCantMakeItVoters.length;

  const weatherQueries = useMemo(
    () =>
      buildWeatherQueryItems(
        data.options.map((option) => ({
          key: option.id,
          latitude: option.latitude,
          longitude: option.longitude,
          playAt: option.playAt ?? data.poll.playAt,
        })),
      ),
    [data.options, data.poll.playAt],
  );

  const weatherForecasts = usePollWeather(weatherQueries);

  const confirmedOption = useMemo(
    () => data.options.find((opt) => opt.id === data.poll.confirmedOptionId) ?? null,
    [data.options, data.poll.confirmedOptionId],
  );

  const hasUnsavedVoteChanges = useMemo(() => {
    if (!data.myResponse) return true;
    if (cantMakeIt !== data.myResponse.cantMakeIt) return true;
    if (cantMakeIt) return false;
    const savedSet = new Set(data.myResponse.selectedOptionIds);
    if (savedSet.size !== selectedOptionIds.length) return true;
    return selectedOptionIds.some((id) => !savedSet.has(id));
  }, [data.myResponse, cantMakeIt, selectedOptionIds]);

  function toggleCourtOption(optionId: string) {
    if (!data.isVotingOpen || !inAudience) return;
    setCantMakeIt(false);
    setSelectedOptionIds((prev) =>
      prev.includes(optionId) ? prev.filter((id) => id !== optionId) : [...prev, optionId],
    );
  }

  function handleSelectCantMakeIt() {
    if (!data.isVotingOpen || !inAudience) return;
    setCantMakeIt((prev) => {
      const next = !prev;
      if (next) {
        setSelectedOptionIds([]);
      }
      return next;
    });
  }

  async function handleSaveVote(event?: React.FormEvent) {
    event?.preventDefault();
    setError(null);
    setFeedback(null);

    if (!cantMakeIt && selectedOptionIds.length === 0) {
      setError("Select every court you can make or choose Can't make it.");
      return;
    }

    setBusyAction("vote");
    try {
      const response = await fetch(`/api/polls/${data.poll.id}/response`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          cantMakeIt,
          selectedOptionIds: cantMakeIt ? [] : selectedOptionIds,
        }),
      });
      const payload = (await response.json().catch(() => ({}))) as {
        error?: string;
        poll?: SerializedCourtPollDetails;
      };
      if (!response.ok || !payload.poll) {
        setError(payload.error || "Could not save your response.");
        return;
      }
      setData(payload.poll);
    } catch {
      setError("Network error while saving your response.");
    } finally {
      setBusyAction(null);
    }
  }

  async function handlePublishAndNotify() {
    setError(null);
    setFeedback(null);
    setBusyAction("publish");
    try {
      const timeZone = getBrowserTimeZone();
      const response = await fetch(`/api/polls/${data.poll.id}/publish`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ timeZone }),
      });
      const payload = (await response.json().catch(() => ({}))) as {
        error?: string;
        poll?: SerializedCourtPollDetails;
        notification?: NotificationDispatchSummary | null;
      };
      if (!response.ok || !payload.poll) {
        setError(payload.error || "Could not publish poll.");
        return;
      }
      setData(payload.poll);
      setFeedback(`Poll is live.${formatNotificationSummary(payload.notification ?? null)}`);
    } catch {
      setError("Network error while publishing poll.");
    } finally {
      setBusyAction(null);
    }
  }

  function handleOptionAdded(
    updatedPoll: SerializedCourtPollDetails,
    addedOptionId: string | null,
    courtName: string,
  ) {
    setData(updatedPoll);
    if (addedOptionId && inAudience) {
      setCantMakeIt(false);
      setSelectedOptionIds((prev) =>
        prev.includes(addedOptionId) ? prev : [...prev, addedOptionId],
      );
    }
    setFeedback(`Added ${courtName} to the poll.`);
  }

  function handleVenueConfirmed(
    updatedPoll: SerializedCourtPollDetails,
    summary: NotificationDispatchSummary | null,
  ) {
    setData(updatedPoll);
    setFeedback(`Venue confirmed.${formatNotificationSummary(summary)}`);
  }

  const deadlinePassed = !data.isVotingOpen && data.poll.status === "published";

  return (
    <div data-hydrated={mounted ? "true" : "false"} className="space-y-5">
      <PollHeaderCard
        data={data}
        groupName={groupName}
        isHost={isHost}
        canDelete={canDelete}
        inAudience={inAudience}
        initialPushEnabled={initialPushEnabled}
        busy={busyAction !== null}
        onPollUpdated={setData}
        onError={setError}
        onClearFeedback={() => setFeedback(null)}
      />

      {confirmedOption &&
        (() => {
          const confirmedMapHref = buildExternalMapUrl({
            courtName: confirmedOption.courtName,
            address: confirmedOption.address,
            latitude: confirmedOption.latitude,
            longitude: confirmedOption.longitude,
            mapUrl: confirmedOption.mapUrl,
            preferAppleMaps,
          });
          const confirmedDistance =
            viewerCoords &&
            confirmedOption.latitude !== null &&
            confirmedOption.longitude !== null
              ? formatDistanceMiles(
                  haversineDistanceMiles(viewerCoords, {
                    latitude: confirmedOption.latitude,
                    longitude: confirmedOption.longitude,
                  }),
                  "away",
                )
              : null;
          const confirmedWeather = weatherForecasts[confirmedOption.id] ?? null;

          return (
            <section
              data-testid="confirmed-court-banner"
              className="rounded-2xl border-[3px] border-black bg-[#ccff00] p-5 space-y-2.5"
            >
              <h2 className="font-display text-xl sm:text-2xl font-black uppercase text-black">
                Confirmed Court: {confirmedOption.courtName}
              </h2>
              {confirmedOption.address && (
                <p className="text-xs font-bold text-black/80">
                  {confirmedOption.address}
                  {confirmedDistance ? ` · ${confirmedDistance}` : ""}
                </p>
              )}
              <p className="text-sm font-bold text-black">
                Play time:{" "}
                <PollTimeDate
                  date={data.poll.playAt}
                  timeClassName="font-black text-black tabular-nums"
                  dateClassName="font-semibold text-black/65"
                />
              </p>
              {confirmedWeather && (
                <div>
                  <WeatherPill forecast={confirmedWeather} uppercase />
                </div>
              )}
              {confirmedMapHref && (
                <a
                  href={confirmedMapHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-xl border-2 border-black bg-white px-3.5 py-2 text-sm font-black text-black shadow-[2px_2px_0px_0px_#000] hover:bg-neutral-50"
                >
                  <MapPinIcon className="h-4 w-4 shrink-0 stroke-[2.25]" />
                  <span>Open court map →</span>
                </a>
              )}
            </section>
          );
        })()}

      {data.poll.status === "draft" && canPublishDraft && (
        <section className="rounded-2xl border-[3px] border-black bg-[#fef08a] p-5 space-y-3">
          <h2 className="font-display text-xl font-black uppercase text-black">Draft Poll</h2>
          <p className="text-sm font-bold text-neutral-900">
            Players cannot see or vote on this poll until you publish it.
          </p>
          <button
            type="button"
            disabled={busyAction !== null}
            onClick={handlePublishAndNotify}
            data-testid="publish-and-notify-button"
            className="w-full sm:w-auto py-3 px-5 rounded-xl bg-[#ccff00] hover:bg-[#b8eb00] text-black border-2 border-black text-base font-black shadow-[4px_4px_0px_0px_#000] active:translate-x-0.5 active:translate-y-0.5 transition-[transform,background-color,box-shadow,border-color,color,opacity] cursor-pointer disabled:opacity-50"
          >
            {busyAction === "publish" ? "Publishing..." : "Publish & notify"}
          </button>
        </section>
      )}

      {data.poll.status !== "draft" && (inAudience || (data.isVotingOpen && isHost)) && (
        <section className="rounded-2xl border-2 border-black bg-[#FFFDF7] p-5 space-y-4">
          {inAudience && (
            <div className="space-y-4">
              <div className="space-y-1">
                <h2 className="font-display text-xl font-black uppercase text-black">
                  {isOpenSignup
                    ? data.isVotingOpen
                      ? "Join a court & time"
                      : "Signup closed"
                    : data.isVotingOpen
                      ? "Where can you play?"
                      : "Voting closed"}
                </h2>
                {!data.isVotingOpen && (
                  <p className="text-xs font-bold text-neutral-700">
                    {isOpenSignup
                      ? "All listed play times have passed."
                      : confirmedOption
                        ? "The host has confirmed the venue."
                        : deadlinePassed
                          ? "The voting deadline has passed. Waiting for the host to confirm a court."
                          : "Voting is closed."}
                  </p>
                )}
              </div>

              <div className="space-y-3">
                {data.options.map((option) => {
                  const checked = !cantMakeIt && selectedOptionIds.includes(option.id);
                  const isConfirmed = data.poll.confirmedOptionId === option.id;
                  const mapHref = buildExternalMapUrl({
                    courtName: option.courtName,
                    address: option.address,
                    latitude: option.latitude,
                    longitude: option.longitude,
                    mapUrl: option.mapUrl,
                    preferAppleMaps,
                  });
                  const distanceText =
                    viewerCoords && option.latitude !== null && option.longitude !== null
                      ? formatDistanceMiles(
                          haversineDistanceMiles(viewerCoords, {
                            latitude: option.latitude,
                            longitude: option.longitude,
                          }),
                          "short",
                        )
                      : null;
                  const forecast = weatherForecasts[option.id] ?? null;
                  const projectedVoters = getProjectedVoters(option.voters, checked);
                  const projectedVoteCount = projectedVoters.length;
                  const showRow2 = Boolean(mapHref || projectedVoters.length > 0);
                  const hadMyResponse = Boolean(data.myResponse);
                  const hasDraftResponse = cantMakeIt || selectedOptionIds.length > 0;
                  const projectedTotalResponded = data.isVotingOpen
                    ? Math.max(
                        0,
                        data.totalResponded + (hasDraftResponse ? 1 : 0) - (hadMyResponse ? 1 : 0),
                      )
                    : data.totalResponded;
                  const voteBarPercent =
                    projectedTotalResponded > 0
                      ? Math.min(100, Math.round((projectedVoteCount / projectedTotalResponded) * 100))
                      : 0;

                  return (
                    <div
                      key={option.id}
                      className={`relative overflow-hidden rounded-2xl border-2 border-black p-3.5 sm:p-4 pb-4 sm:pb-4.5 transition-colors ${
                        isConfirmed || checked ? "bg-[#ecfccb]" : "bg-white"
                      }`}
                    >
                      {/* Row 1: Checkbox + full-width court name & address + compact vote count */}
                      <div className="flex items-start justify-between gap-3">
                        <label
                          className={`flex items-start gap-2.5 flex-1 min-w-0 ${
                            data.isVotingOpen ? "cursor-pointer" : ""
                          }`}
                        >
                          <span className="relative mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center">
                            <input
                              type="checkbox"
                              checked={checked}
                              disabled={!data.isVotingOpen || busyAction !== null}
                              onChange={() => toggleCourtOption(option.id)}
                              data-testid={`court-option-${option.id}`}
                              className="peer absolute inset-0 h-full w-full cursor-pointer opacity-0 disabled:cursor-default"
                            />
                            <span
                              aria-hidden="true"
                              className={`pointer-events-none inline-flex h-5 w-5 items-center justify-center rounded-md border-2 border-black transition-colors peer-focus-visible:ring-2 peer-focus-visible:ring-black peer-focus-visible:ring-offset-1 ${
                                checked ? "bg-black text-[#ccff00]" : "bg-white text-transparent"
                              }`}
                            >
                              <CheckIcon className="h-3.5 w-3.5 stroke-[3]" />
                            </span>
                          </span>
                          <div className="min-w-0 flex-1">
                            <span className="block font-display text-lg sm:text-xl font-black uppercase text-black leading-tight break-words">
                              {option.courtName}
                            </span>
                            {(isOpenSignup || option.playAt) && (
                              <span className="block mt-0.5 text-sm leading-snug">
                                <PollTimeDate
                                  date={option.playAt ?? data.poll.playAt}
                                  timeClassName="font-black text-black tabular-nums"
                                  dateClassName="text-xs font-semibold text-neutral-500"
                                />
                              </span>
                            )}
                            {option.address && (
                              <span className="block mt-0.5 text-xs font-semibold text-neutral-600 leading-snug break-words">
                                {option.address}
                              </span>
                            )}
                          </div>
                        </label>
                        <span
                          data-testid={`court-option-count-${option.id}`}
                          aria-label={`${projectedVoteCount} ${isOpenSignup ? "joined" : projectedVoteCount === 1 ? "vote" : "votes"}`}
                          className="shrink-0 font-mono text-base font-black text-black tabular-nums leading-tight"
                        >
                          {projectedVoteCount}
                        </span>
                      </div>

                      {/* Row 2: Distance · Map pinned left, 22px avatar stack pinned right */}
                      {showRow2 && (
                        <div className="mt-2 pl-[30px] flex items-center justify-between gap-2 min-w-0">
                          {mapHref && (
                            <a
                              href={mapHref}
                              target="_blank"
                              rel="noopener noreferrer"
                              onClick={(e) => e.stopPropagation()}
                              data-testid={`court-map-link-${option.id}`}
                              className="relative inline-flex min-h-7 items-center gap-1 text-xs font-black uppercase tracking-wide text-neutral-700 hover:text-black underline decoration-2 underline-offset-2 shrink-0 touch-manipulation before:absolute before:-inset-y-2 before:-inset-x-1 before:content-['']"
                            >
                              <MapPinIcon className="h-3.5 w-3.5 shrink-0 stroke-[2.25]" />
                              <span>{distanceText ? `${distanceText} · Map` : "Map"}</span>
                            </a>
                          )}

                          {projectedVoters.length > 0 && (
                            <VoterAvatarStack
                              voters={projectedVoters}
                              onOpen={() => setVoterSheetTarget({ kind: "option", optionId: option.id })}
                              ariaLabel={`View ${projectedVoters.length} ${projectedVoters.length === 1 ? "player" : "players"} for ${option.courtName}`}
                              testId={`court-option-voters-${option.id}`}
                              className="shrink-0 ml-auto"
                            />
                          )}
                        </div>
                      )}

                      {forecast && (
                        <div className="mt-2 pl-[30px]">
                          <WeatherPill forecast={forecast} uppercase />
                        </div>
                      )}

                      {/* Bottom shadow bar representing projected vote share */}
                      <div
                        aria-hidden="true"
                        data-testid={`court-option-bar-${option.id}`}
                        className="pointer-events-none absolute inset-x-0 bottom-0 h-1.5 bg-black/[0.06]"
                      >
                        <div
                          className="h-full bg-black transition-[width] duration-300 ease-out"
                          style={{ width: `${voteBarPercent}%` }}
                        />
                      </div>
                    </div>
                  );
                })}

                <div
                  className={`rounded-2xl border-2 border-black p-3.5 transition-[transform,background-color,box-shadow,border-color,color,opacity] ${
                    cantMakeIt ? "bg-neutral-200" : "bg-white"
                  }`}
                >
                  <div className="flex items-center justify-between gap-3">
                    <label
                      className={`flex items-center gap-2.5 flex-1 min-w-0 ${
                        data.isVotingOpen ? "cursor-pointer" : ""
                      }`}
                    >
                      <span className="relative inline-flex h-5 w-5 shrink-0 items-center justify-center">
                        <input
                          type="checkbox"
                          checked={cantMakeIt}
                          disabled={!data.isVotingOpen || busyAction !== null}
                          onChange={handleSelectCantMakeIt}
                          data-testid="cant-make-it-option"
                          className="peer absolute inset-0 h-full w-full cursor-pointer opacity-0 disabled:cursor-default"
                        />
                        <span
                          aria-hidden="true"
                          className={`pointer-events-none inline-flex h-5 w-5 items-center justify-center rounded-md border-2 border-black transition-colors peer-focus-visible:ring-2 peer-focus-visible:ring-black peer-focus-visible:ring-offset-1 ${
                            cantMakeIt ? "bg-black text-[#ccff00]" : "bg-white text-transparent"
                          }`}
                        >
                          <CheckIcon className="h-3.5 w-3.5 stroke-[3]" />
                        </span>
                      </span>
                      <span className="text-base font-black text-black">Can&apos;t make it</span>
                    </label>

                    <div className="flex items-center gap-2.5 shrink-0">
                      {projectedCantMakeItVoters.length > 0 && (
                        <VoterAvatarStack
                          voters={projectedCantMakeItVoters}
                          onOpen={() => setVoterSheetTarget({ kind: "cantMakeIt" })}
                          ariaLabel={`View ${projectedCantMakeItVoters.length} ${projectedCantMakeItVoters.length === 1 ? "player" : "players"} who can't make it`}
                          testId="cant-make-it-voters"
                        />
                      )}
                      <span
                        aria-label={`${projectedCantMakeItCount} can't make it`}
                        className="font-mono text-base font-black text-neutral-700 tabular-nums"
                      >
                        {projectedCantMakeItCount}
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {data.isVotingOpen && (inAudience || isHost) && data.options.length < 12 && (
                <SuggestCourtForm
                  pollId={data.poll.id}
                  pollPlayAt={data.poll.playAt}
                  isOpenSignup={isOpenSignup}
                  existingOptions={data.options}
                  savedCourts={savedCourts}
                  viewerCoords={viewerCoords}
                  disabled={busyAction !== null}
                  onOptionAdded={handleOptionAdded}
                  onError={setError}
                  onClearFeedback={() => setFeedback(null)}
                />
              )}

              {data.isVotingOpen &&
                (() => {
                  const isSavedUpToDate = Boolean(data.myResponse) && !hasUnsavedVoteChanges;
                  return (
                    <button
                      type="button"
                      onClick={() => void handleSaveVote()}
                      disabled={busyAction !== null || isSavedUpToDate}
                      data-testid="save-poll-response-button"
                      className={`w-full inline-flex items-center justify-center gap-2 py-3.5 px-5 rounded-xl border-2 text-base font-black transition-[transform,background-color,box-shadow,border-color,color,opacity] ${
                        isSavedUpToDate
                          ? "bg-[#F6F5EE] text-neutral-600 border-neutral-300 cursor-default"
                          : "bg-[#ccff00] hover:bg-[#b8eb00] text-black border-black shadow-[4px_4px_0px_0px_#000] active:translate-x-0.5 active:translate-y-0.5 cursor-pointer disabled:opacity-50"
                      }`}
                    >
                      {busyAction === "vote" ? (
                        "Saving..."
                      ) : isSavedUpToDate ? (
                        <>
                          <CheckIcon className="h-4 w-4 stroke-[3]" />
                          <span>{isOpenSignup ? "Signed up" : "Response saved"}</span>
                        </>
                      ) : isOpenSignup ? (
                        data.myResponse ? (
                          "Update signup"
                        ) : (
                          "Save signup"
                        )
                      ) : data.myResponse ? (
                        "Update response"
                      ) : (
                        "Save response"
                      )}
                    </button>
                  );
                })()}
            </div>
          )}
        </section>
      )}

      {!isOpenSignup && isHost && data.poll.status === "published" && (
        <ConfirmVenueSheet
          data={data}
          disabled={busyAction !== null}
          onConfirmed={handleVenueConfirmed}
          onError={setError}
          onClearFeedback={() => setFeedback(null)}
        />
      )}

      {feedback && (
        <p
          role="status"
          className="rounded-xl border-2 border-black bg-[#ecfccb] px-4 py-3 text-sm font-bold text-black"
        >
          {feedback}
        </p>
      )}
      {error && (
        <p
          role="alert"
          className="rounded-xl border-2 border-red-700 bg-red-50 px-4 py-3 text-sm font-bold text-red-800"
        >
          {error}
        </p>
      )}
      {(() => {
        if (!voterSheetTarget) {
          return (
            <VoterListSheet
              isOpen={false}
              onClose={() => setVoterSheetTarget(null)}
              title=""
              subtitle=""
              statusLabel={isOpenSignup ? "Joined" : "Voted"}
              voters={[]}
              currentAccountId={currentAccountId}
            />
          );
        }

        if (voterSheetTarget.kind === "cantMakeIt") {
          const count = projectedCantMakeItVoters.length;
          return (
            <VoterListSheet
              isOpen
              onClose={() => setVoterSheetTarget(null)}
              title="Can't make it"
              subtitle={`${count} ${count === 1 ? "player" : "players"} can't make it`}
              statusLabel="Can't make it"
              voters={projectedCantMakeItVoters}
              currentAccountId={currentAccountId}
            />
          );
        }

        const targetOption = data.options.find((opt) => opt.id === voterSheetTarget.optionId);
        const isTargetSelected = Boolean(
          targetOption && !cantMakeIt && selectedOptionIds.includes(targetOption.id),
        );
        const voters = targetOption
          ? getProjectedVoters(targetOption.voters, isTargetSelected)
          : [];
        const count = voters.length;
        const verb = isOpenSignup ? "joined" : "voted";
        return (
          <VoterListSheet
            isOpen={Boolean(targetOption)}
            onClose={() => setVoterSheetTarget(null)}
            title={targetOption?.courtName ?? ""}
            subtitle={`${count} ${count === 1 ? "player" : "players"} ${verb}`}
            statusLabel={isOpenSignup ? "Joined" : "Voted"}
            voters={voters}
            currentAccountId={currentAccountId}
          />
        );
      })()}
    </div>
  );
}
