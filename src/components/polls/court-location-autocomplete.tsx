"use client";

import React, { useEffect, useId, useMemo, useRef, useState } from "react";
import type { SavedGroupCourt } from "@/lib/polls/types";
import {
  buildExternalMapUrl,
  formatDistanceMiles,
  haversineDistanceMiles,
  isApplePlatform,
  type Coordinates,
  type PlaceSuggestion,
} from "@/lib/polls/location";
import type { CourtWeatherForecast } from "@/lib/polls/weather";
import { MapPinIcon, XIcon } from "@/components/ui/icons";
import { WeatherPill } from "./weather-pill";

export interface CourtLocationValue {
  readonly courtName: string;
  readonly address: string | null;
  readonly latitude: number | null;
  readonly longitude: number | null;
}

export function CourtLocationAutocomplete({
  value,
  onChange,
  ariaLabel,
  inputTestId,
  required = false,
  placeholder = "Search court, park, or address...",
  viewerCoords = null,
  savedCourts = [],
  forecast = null,
}: {
  value: CourtLocationValue;
  onChange: (next: CourtLocationValue) => void;
  ariaLabel: string;
  inputTestId?: string;
  required?: boolean;
  placeholder?: string;
  viewerCoords?: Coordinates | null;
  savedCourts?: readonly SavedGroupCourt[];
  forecast?: CourtWeatherForecast | null;
}) {
  const listboxId = useId();
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const [isOpen, setIsOpen] = useState(false);
  const [remoteSuggestions, setRemoteSuggestions] = useState<PlaceSuggestion[]>([]);
  const [loading, setLoading] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);

  const hasPinnedLocation =
    value.courtName.trim().length > 0 &&
    ((value.latitude !== null && value.longitude !== null) || Boolean(value.address));

  const query = value.courtName;
  const trimmedQuery = query.trim();

  useEffect(() => {
    if (hasPinnedLocation || !isOpen || trimmedQuery.length < 2) return;

    const controller = new AbortController();
    const timer = setTimeout(() => {
      setLoading(true);
      const params = new URLSearchParams({ q: trimmedQuery });
      if (viewerCoords) {
        params.set("lat", viewerCoords.latitude.toFixed(4));
        params.set("lon", viewerCoords.longitude.toFixed(4));
      }

      fetch(`/api/polls/places?${params.toString()}`, {
        signal: controller.signal,
      })
        .then(async (res) => {
          if (!res.ok) return { suggestions: [] };
          return (await res.json()) as { suggestions?: PlaceSuggestion[] };
        })
        .then((data) => {
          if (controller.signal.aborted) return;
          setRemoteSuggestions(Array.isArray(data.suggestions) ? data.suggestions : []);
        })
        .catch(() => {
          if (!controller.signal.aborted) {
            setRemoteSuggestions([]);
          }
        })
        .finally(() => {
          if (!controller.signal.aborted) {
            setLoading(false);
          }
        });
    }, 250);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [trimmedQuery, hasPinnedLocation, isOpen, viewerCoords]);

  useEffect(() => {
    if (!isOpen) return;
    const handleClickOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [isOpen]);

  const savedMatches = useMemo<PlaceSuggestion[]>(() => {
    const trimmed = query.trim().toLowerCase();
    return savedCourts
      .filter((court) => {
        if (!trimmed) return true;
        return (
          court.courtName.toLowerCase().includes(trimmed) ||
          (court.address?.toLowerCase().includes(trimmed) ?? false)
        );
      })
      .slice(0, 4)
      .map((court, idx) => ({
        id: `saved_${idx}_${court.courtName.toLowerCase()}`,
        name: court.courtName,
        address: court.address ?? "",
        latitude: court.latitude ?? Number.NaN,
        longitude: court.longitude ?? Number.NaN,
        source: "saved" as const,
      }));
  }, [savedCourts, query]);

  const combinedSuggestions = useMemo(() => {
    const activeRemote = trimmedQuery.length >= 2 ? remoteSuggestions : [];
    const seenNames = new Set(savedMatches.map((s) => s.name.trim().toLowerCase()));
    const filteredRemote = activeRemote.filter(
      (s) => !seenNames.has(s.name.trim().toLowerCase()),
    );
    return [...savedMatches, ...filteredRemote].slice(0, 7);
  }, [savedMatches, remoteSuggestions, trimmedQuery]);

  function selectSuggestion(suggestion: PlaceSuggestion) {
    const hasCoords =
      Number.isFinite(suggestion.latitude) && Number.isFinite(suggestion.longitude);
    onChange({
      courtName: suggestion.name,
      address: suggestion.address || null,
      latitude: hasCoords ? suggestion.latitude : null,
      longitude: hasCoords ? suggestion.longitude : null,
    });
    setIsOpen(false);
    setActiveIndex(-1);
    setRemoteSuggestions([]);
  }

  function clearSelectedLocation() {
    onChange({
      courtName: "",
      address: null,
      latitude: null,
      longitude: null,
    });
    setIsOpen(false);
    setActiveIndex(-1);
    requestAnimationFrame(() => {
      inputRef.current?.focus();
    });
  }

  if (hasPinnedLocation) {
    const distanceText =
      viewerCoords && value.latitude !== null && value.longitude !== null
        ? formatDistanceMiles(
            haversineDistanceMiles(viewerCoords, {
              latitude: value.latitude,
              longitude: value.longitude,
            }),
            "away",
          )
        : null;
    const subtitleParts = [value.address, distanceText].filter(Boolean);
    const mapHref = buildExternalMapUrl({
      courtName: value.courtName,
      address: value.address,
      latitude: value.latitude,
      longitude: value.longitude,
      preferAppleMaps: isApplePlatform(),
    });

    return (
      <div className="space-y-2" data-testid="selected-court-location">
        <div className="flex items-center justify-between gap-3 rounded-xl border-2 border-black bg-[#FFFDF7] px-3.5 py-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <MapPinIcon className="h-4 w-4 shrink-0 text-black stroke-[2.25]" />
            <div className="min-w-0">
              <p className="text-sm font-black text-black truncate">{value.courtName}</p>
              {subtitleParts.length > 0 && (
                <p className="text-xs font-semibold text-neutral-600 truncate">
                  {subtitleParts.join(" · ")}
                </p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {mapHref && (
              <a
                href={mapHref}
                target="_blank"
                rel="noopener noreferrer"
                className="text-xs font-black text-black underline decoration-2 underline-offset-2 hover:text-neutral-700"
              >
                Open Map
              </a>
            )}
            <button
              type="button"
              onClick={clearSelectedLocation}
              aria-label={`Clear ${value.courtName}`}
              className="relative inline-flex h-8 w-8 items-center justify-center rounded-lg text-neutral-600 hover:bg-neutral-200 hover:text-black transition-colors cursor-pointer before:absolute before:-inset-1.5 before:content-['']"
            >
              <XIcon className="h-4 w-4 stroke-[2.5]" />
            </button>
          </div>
        </div>

        {forecast && (
          <div>
            <WeatherPill forecast={forecast} />
          </div>
        )}
      </div>
    );
  }

  const isSearching = loading && trimmedQuery.length >= 2;
  const showDropdown = isOpen && (combinedSuggestions.length > 0 || isSearching);

  return (
    <div ref={containerRef} className="relative">
      <div className="relative">
        <MapPinIcon className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-neutral-500 stroke-[2.25]" />
        <input
          ref={inputRef}
          type="text"
          role="combobox"
          aria-expanded={showDropdown}
          aria-controls={listboxId}
          aria-autocomplete="list"
          aria-label={ariaLabel}
          data-testid={inputTestId}
          required={required}
          value={value.courtName}
          onFocus={() => setIsOpen(true)}
          onChange={(e) => {
            onChange({
              courtName: e.target.value,
              address: null,
              latitude: null,
              longitude: null,
            });
            setIsOpen(true);
            setActiveIndex(-1);
          }}
          onKeyDown={(e) => {
            if (!showDropdown || combinedSuggestions.length === 0) return;
            if (e.key === "ArrowDown") {
              e.preventDefault();
              setActiveIndex((prev) => (prev + 1) % combinedSuggestions.length);
            } else if (e.key === "ArrowUp") {
              e.preventDefault();
              setActiveIndex((prev) =>
                prev <= 0 ? combinedSuggestions.length - 1 : prev - 1,
              );
            } else if (e.key === "Enter" && activeIndex >= 0) {
              e.preventDefault();
              const chosen = combinedSuggestions[activeIndex];
              if (chosen) selectSuggestion(chosen);
            } else if (e.key === "Escape") {
              setIsOpen(false);
              setActiveIndex(-1);
            }
          }}
          placeholder={placeholder}
          maxLength={120}
          autoComplete="off"
          className="w-full rounded-xl border-2 border-black bg-white pl-10 pr-4 py-3 text-sm font-bold text-black placeholder:font-semibold placeholder:text-neutral-500 focus:outline-none focus:ring-2 focus:ring-black"
        />
      </div>

      {showDropdown && (
        <ul
          id={listboxId}
          role="listbox"
          aria-label="Location suggestions"
          className="absolute left-0 right-0 top-full z-40 mt-1.5 max-h-64 overflow-y-auto rounded-xl border-2 border-black bg-[#FFFDF7] p-1.5 space-y-0.5"
        >
          {combinedSuggestions.map((suggestion, idx) => {
            const hasCoords =
              Number.isFinite(suggestion.latitude) && Number.isFinite(suggestion.longitude);
            const distanceText =
              viewerCoords && hasCoords
                ? formatDistanceMiles(
                    haversineDistanceMiles(viewerCoords, {
                      latitude: suggestion.latitude,
                      longitude: suggestion.longitude,
                    }),
                    "short",
                  )
                : null;
            const isActive = idx === activeIndex;

            return (
              <li
                key={`${suggestion.id}_${idx}`}
                role="option"
                aria-selected={isActive}
              >
                <button
                  type="button"
                  onMouseDown={(e) => {
                    e.preventDefault();
                    selectSuggestion(suggestion);
                  }}
                  className={`flex w-full items-center justify-between gap-2.5 rounded-lg px-3 py-2.5 text-left transition-colors cursor-pointer ${
                    isActive ? "bg-[#ecfccb]" : "hover:bg-[#F0EEE7]"
                  }`}
                >
                  <div className="flex items-start gap-2.5 min-w-0">
                    <MapPinIcon className="mt-0.5 h-4 w-4 shrink-0 text-neutral-700 stroke-[2.25]" />
                    <div className="min-w-0">
                      <p className="text-sm font-black text-black truncate">{suggestion.name}</p>
                      {suggestion.address && (
                        <p className="text-xs font-semibold text-neutral-600 truncate">
                          {suggestion.address}
                        </p>
                      )}
                    </div>
                  </div>
                  <div className="shrink-0 text-right">
                    {suggestion.source === "saved" ? (
                      <span className="text-[11px] font-black uppercase text-neutral-500">
                        Recent
                      </span>
                    ) : distanceText ? (
                      <span className="font-mono text-xs font-bold text-neutral-600">
                        {distanceText}
                      </span>
                    ) : null}
                  </div>
                </button>
              </li>
            );
          })}

          {isSearching && combinedSuggestions.length === 0 && (
            <li className="px-3 py-2.5 text-xs font-bold text-neutral-500">
              Searching locations...
            </li>
          )}
        </ul>
      )}
    </div>
  );
}
