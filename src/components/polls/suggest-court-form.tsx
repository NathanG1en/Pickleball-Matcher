"use client";

import React, { useMemo, useState } from "react";
import type { Coordinates } from "@/lib/polls/location";
import type { SavedGroupCourt, SerializedCourtPollDetails } from "@/lib/polls/types";
import {
  CourtLocationAutocomplete,
  type CourtLocationValue,
} from "./court-location-autocomplete";
import { toLocalDateTimeInput } from "./poll-client-utils";
import { usePollWeather, type WeatherQueryItem } from "./use-poll-weather";

const EMPTY_LOCATION: CourtLocationValue = {
  courtName: "",
  address: null,
  latitude: null,
  longitude: null,
};

export function SuggestCourtForm({
  pollId,
  pollPlayAt,
  isOpenSignup,
  existingOptions,
  savedCourts,
  viewerCoords,
  disabled,
  onOptionAdded,
  onError,
  onClearFeedback,
}: {
  pollId: string;
  pollPlayAt: string;
  isOpenSignup: boolean;
  existingOptions: SerializedCourtPollDetails["options"];
  savedCourts: readonly SavedGroupCourt[];
  viewerCoords: Coordinates | null;
  disabled: boolean;
  onOptionAdded: (
    poll: SerializedCourtPollDetails,
    addedOptionId: string | null,
    courtName: string,
  ) => void;
  onError: (message: string | null) => void;
  onClearFeedback: () => void;
}) {
  const [showSuggestForm, setShowSuggestForm] = useState(false);
  const [suggestLocation, setSuggestLocation] = useState<CourtLocationValue>(EMPTY_LOCATION);
  const [suggestPlayAt, setSuggestPlayAt] = useState(() => toLocalDateTimeInput(pollPlayAt));
  const [submitting, setSubmitting] = useState(false);

  const weatherQueries = useMemo<WeatherQueryItem[]>(() => {
    if (!showSuggestForm || suggestLocation.latitude === null || suggestLocation.longitude === null) {
      return [];
    }
    const rawPlayAt = isOpenSignup && suggestPlayAt ? new Date(suggestPlayAt) : new Date(pollPlayAt);
    if (Number.isNaN(rawPlayAt.getTime())) return [];
    return [
      {
        key: "__suggest__",
        latitude: suggestLocation.latitude,
        longitude: suggestLocation.longitude,
        playAt: rawPlayAt.toISOString(),
      },
    ];
  }, [
    showSuggestForm,
    suggestLocation.latitude,
    suggestLocation.longitude,
    isOpenSignup,
    suggestPlayAt,
    pollPlayAt,
  ]);

  const weatherForecasts = usePollWeather(weatherQueries);

  const availableSaved = useMemo(
    () =>
      savedCourts.filter(
        (court) =>
          !existingOptions.some(
            (opt) =>
              opt.courtName.trim().toLowerCase() === court.courtName.trim().toLowerCase(),
          ),
      ),
    [savedCourts, existingOptions],
  );

  async function handleSuggestCourt(event?: React.FormEvent) {
    event?.preventDefault();
    onError(null);
    onClearFeedback();
    const trimmedName = suggestLocation.courtName.trim();
    if (!trimmedName) {
      onError("Enter a court name to add.");
      return;
    }
    let slotPlayAtIso: string | undefined;
    if (isOpenSignup) {
      const parsedSlot = suggestPlayAt ? new Date(suggestPlayAt) : null;
      if (!parsedSlot || Number.isNaN(parsedSlot.getTime())) {
        onError("Enter a valid date and time for this slot.");
        return;
      }
      slotPlayAtIso = parsedSlot.toISOString();
    }
    setSubmitting(true);
    try {
      const response = await fetch(`/api/polls/${pollId}/options`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          courtName: trimmedName,
          address: suggestLocation.address,
          latitude: suggestLocation.latitude,
          longitude: suggestLocation.longitude,
          ...(slotPlayAtIso ? { playAt: slotPlayAtIso } : {}),
        }),
      });
      const payload = (await response.json().catch(() => ({}))) as {
        error?: string;
        poll?: SerializedCourtPollDetails;
      };
      if (!response.ok || !payload.poll) {
        onError(payload.error || "Could not add court option.");
        return;
      }
      const addedOption =
        payload.poll.options.find(
          (opt) =>
            opt.courtName.trim().toLowerCase() === trimmedName.toLowerCase() &&
            (!slotPlayAtIso || opt.playAt === slotPlayAtIso),
        ) ?? payload.poll.options.at(-1);

      setSuggestLocation(EMPTY_LOCATION);
      setShowSuggestForm(false);
      onOptionAdded(payload.poll, addedOption?.id ?? null, trimmedName);
    } catch {
      onError("Network error while adding court option.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div data-testid="suggest-court-section">
      {!showSuggestForm ? (
        <button
          type="button"
          onClick={() => setShowSuggestForm(true)}
          data-testid="toggle-suggest-court-button"
          className="w-full py-3 px-4 rounded-xl border-2 border-dashed border-neutral-400 hover:border-black bg-white hover:bg-neutral-50 text-sm font-bold text-neutral-700 hover:text-black transition-colors cursor-pointer"
        >
          {isOpenSignup ? "+ Add a court & time" : "+ Suggest another court"}
        </button>
      ) : (
        <form
          onSubmit={handleSuggestCourt}
          className="border-t border-neutral-200 pt-4 space-y-3"
        >
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-display text-base font-black uppercase text-black">
              {isOpenSignup ? "Add a court & time" : "Suggest a court"}
            </h3>
            <button
              type="button"
              onClick={() => setShowSuggestForm(false)}
              data-testid="toggle-suggest-court-button"
              className="text-xs font-bold text-neutral-600 hover:text-black cursor-pointer"
            >
              Cancel
            </button>
          </div>

          {availableSaved.length > 0 && (
            <div className="space-y-1.5">
              <p className="text-xs font-black uppercase text-neutral-600">
                Recent group courts
              </p>
              <div className="flex flex-wrap gap-2">
                {availableSaved.map((court) => (
                  <button
                    key={court.courtName}
                    type="button"
                    onClick={() => {
                      setSuggestLocation({
                        courtName: court.courtName,
                        address: court.address,
                        latitude: court.latitude,
                        longitude: court.longitude,
                      });
                    }}
                    className="px-2.5 py-1 rounded-lg border-2 border-black bg-white hover:bg-[#fef08a] text-xs font-bold text-black shadow-[2px_2px_0px_0px_#000] active:translate-x-0.5 active:translate-y-0.5 cursor-pointer"
                  >
                    + {court.courtName}
                  </button>
                ))}
              </div>
            </div>
          )}

          <CourtLocationAutocomplete
            value={suggestLocation}
            onChange={setSuggestLocation}
            ariaLabel="Suggested court name"
            inputTestId="suggest-court-name-input"
            required
            placeholder="Search court, park, or address..."
            viewerCoords={viewerCoords}
            savedCourts={savedCourts}
            forecast={weatherForecasts.__suggest__ ?? null}
          />
          {isOpenSignup && (
            <input
              type="datetime-local"
              required
              aria-label="Slot date and time"
              value={suggestPlayAt}
              onChange={(e) => setSuggestPlayAt(e.target.value)}
              data-testid="suggest-court-time-input"
              className="w-full rounded-xl border-2 border-black bg-white px-4 py-3 text-sm font-bold text-black focus:outline-none focus:ring-2 focus:ring-[#ccff00]"
            />
          )}
          <div className="flex items-center justify-end gap-3 pt-1">
            <button
              type="button"
              onClick={() => setShowSuggestForm(false)}
              className="text-sm font-bold text-neutral-600 hover:text-black cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={disabled || submitting}
              data-testid="submit-suggest-court-button"
              className="px-4 py-2.5 rounded-xl border-2 border-black bg-black hover:bg-neutral-800 text-[#ccff00] text-sm font-black shadow-[2px_2px_0px_0px_#000] active:translate-x-0.5 active:translate-y-0.5 cursor-pointer disabled:opacity-50"
            >
              {submitting ? "Adding..." : isOpenSignup ? "Add slot" : "Add court"}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
