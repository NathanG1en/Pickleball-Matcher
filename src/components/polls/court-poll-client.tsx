"use client";

import React, { useMemo, useState, useSyncExternalStore } from "react";
import type {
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
import { formatNotificationSummary, getBrowserTimeZone } from "./poll-client-utils";
import { PollHeaderCard } from "./poll-header-card";
import { PollTimeDate } from "./poll-time-date";
import { SuggestCourtForm } from "./suggest-court-form";
import { usePollWeather, type WeatherQueryItem } from "./use-poll-weather";
import { useViewerLocation } from "./use-viewer-location";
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
}: {
  initialPoll: SerializedCourtPollDetails;
  groupName: string;
  isHost: boolean;
  canDelete?: boolean;
  inAudience: boolean;
  initialPushEnabled: boolean;
  savedCourts?: readonly SavedGroupCourt[];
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
  const [busyAction, setBusyAction] = useState<"vote" | "publish" | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const isOpenSignup = data.poll.pollType === "open_signup";
  const canPublishDraft = isHost || (isOpenSignup && canDelete);

  const weatherQueries = useMemo<WeatherQueryItem[]>(() => {
    const items: WeatherQueryItem[] = [];
    for (const option of data.options) {
      if (option.latitude !== null && option.longitude !== null) {
        items.push({
          key: option.id,
          latitude: option.latitude,
          longitude: option.longitude,
          playAt: option.playAt ?? data.poll.playAt,
        });
      }
    }
    return items;
  }, [data.options, data.poll.playAt]);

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
            className="w-full sm:w-auto py-3 px-5 rounded-xl bg-[#ccff00] hover:bg-[#b8eb00] text-black border-2 border-black text-base font-black shadow-[4px_4px_0px_0px_#000] active:translate-x-0.5 active:translate-y-0.5 transition-all cursor-pointer disabled:opacity-50"
          >
            {busyAction === "publish" ? "Publishing..." : "Publish & notify"}
          </button>
        </section>
      )}

      {data.poll.status !== "draft" && (inAudience || (data.isVotingOpen && isHost)) && (
        <section className="rounded-2xl border-[3px] border-black bg-white p-5 space-y-4">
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

                  return (
                    <div
                      key={option.id}
                      className={`rounded-2xl border-2 border-black p-4 transition-all ${
                        isConfirmed || checked ? "bg-[#ecfccb]" : "bg-white"
                      } ${
                        data.isVotingOpen && (checked || isConfirmed)
                          ? "shadow-[3px_3px_0px_0px_#000]"
                          : ""
                      }`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <label
                          className={`flex items-start gap-3 flex-1 min-w-0 ${
                            data.isVotingOpen ? "cursor-pointer" : ""
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            disabled={!data.isVotingOpen || busyAction !== null}
                            onChange={() => toggleCourtOption(option.id)}
                            data-testid={`court-option-${option.id}`}
                            className="mt-1 h-5 w-5 rounded accent-black shrink-0"
                          />
                          <div className="min-w-0">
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
                            {mapHref && (
                              <a
                                href={mapHref}
                                target="_blank"
                                rel="noopener noreferrer"
                                onClick={(e) => e.stopPropagation()}
                                data-testid={`court-map-link-${option.id}`}
                                className="inline-flex items-center gap-1 mt-1 text-xs font-black uppercase tracking-wide text-neutral-700 hover:text-black underline decoration-2 underline-offset-2"
                              >
                                <MapPinIcon className="h-3.5 w-3.5 shrink-0 stroke-[2.25]" />
                                <span>{distanceText ? `${distanceText} · Map` : "Map"}</span>
                              </a>
                            )}
                          </div>
                        </label>
                        <span className="shrink-0 font-mono text-sm font-black text-black tabular-nums">
                          {option.voteCount}{" "}
                          {isOpenSignup ? "joined" : option.voteCount === 1 ? "vote" : "votes"}
                        </span>
                      </div>
                      {forecast && (
                        <div className="mt-2 pl-8">
                          <WeatherPill forecast={forecast} uppercase />
                        </div>
                      )}
                      {(isOpenSignup || isHost) && option.voterNames.length > 0 && (
                        <p className="mt-2.5 pl-8 text-xs font-bold text-neutral-700">
                          {option.voterNames.join(", ")}
                        </p>
                      )}
                    </div>
                  );
                })}

                <label
                  className={`flex items-center justify-between gap-3 rounded-xl border-2 border-black p-3.5 ${
                    cantMakeIt ? "bg-neutral-200" : "bg-white"
                  } ${data.isVotingOpen ? "cursor-pointer" : ""}`}
                >
                  <span className="flex items-center gap-3">
                    <input
                      type="checkbox"
                      checked={cantMakeIt}
                      disabled={!data.isVotingOpen || busyAction !== null}
                      onChange={handleSelectCantMakeIt}
                      data-testid="cant-make-it-option"
                      className="h-5 w-5 accent-black"
                    />
                    <span className="text-base font-black text-black">Can&apos;t make it</span>
                  </span>
                  <span className="font-mono text-sm font-black text-neutral-700">
                    {data.cantMakeItCount}{" "}
                    {isOpenSignup ? "" : data.cantMakeItCount === 1 ? "vote" : "votes"}
                  </span>
                </label>
                {isHost && data.cantMakeItNames.length > 0 && (
                  <p className="pl-2 text-xs font-bold text-neutral-700">
                    Can&apos;t make it: {data.cantMakeItNames.join(", ")}
                  </p>
                )}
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
                      className={`w-full inline-flex items-center justify-center gap-2 py-3.5 px-5 rounded-xl border-2 text-base font-black transition-all ${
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
    </div>
  );
}
