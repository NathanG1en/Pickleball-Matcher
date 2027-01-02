"use client";

import React, { useEffect, useRef, useState } from "react";
import type { ChallengeTemplateRecord } from "@/lib/domain/types";
import type { RosterPlayerOption } from "@/components/training/inline-result-logger";
import { ChevronDownIcon, SearchIcon, XIcon } from "@/components/ui/icons";

function formatPartnerUnitLabel(challenge: ChallengeTemplateRecord): string {
  if (challenge.trackingFormat === "timed") return "Seconds";
  if (challenge.trackingFormat === "wins") {
    if (challenge.scoreUnit === "points") return "Points";
    if (challenge.scoreUnit === "games") return "Games";
    return "Wins";
  }
  const unit = challenge.scoreUnit.trim();
  if (!unit) return "Score";
  return unit.charAt(0).toUpperCase() + unit.slice(1);
}

export interface PartnerScoreCardProps {
  readonly challenge: ChallengeTemplateRecord;
  readonly rosterPlayers: readonly RosterPlayerOption[];
  readonly selectedPartnerId: string;
  readonly onSelectPartner: (partnerId: string) => void;
  readonly onClearPartner: () => void;
  readonly partnerScoreInput: string;
  readonly onChangePartnerScore: (value: string) => void;
  readonly partnerAttemptsInput: string;
  readonly onChangePartnerAttempts: (value: string) => void;
  readonly defaultAttempts: number;
}

export function PartnerScoreCard({
  challenge,
  rosterPlayers,
  selectedPartnerId,
  onSelectPartner,
  onClearPartner,
  partnerScoreInput,
  onChangePartnerScore,
  partnerAttemptsInput,
  onChangePartnerAttempts,
  defaultAttempts,
}: PartnerScoreCardProps) {
  const isAccuracy = challenge.trackingFormat === "accuracy";
  const isTimed = challenge.trackingFormat === "timed";
  const unitLabel = formatPartnerUnitLabel(challenge);

  const [isSearching, setIsSearching] = useState(!selectedPartnerId);
  const [query, setQuery] = useState("");
  const [highlightedIndex, setHighlightedIndex] = useState(0);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (isSearching) {
      searchInputRef.current?.focus();
    }
  }, [isSearching]);

  const selectedPartner = rosterPlayers.find((p) => p.id === selectedPartnerId) ?? null;

  const trimmedQuery = query.trim().toLowerCase();
  const filteredPlayers = trimmedQuery
    ? rosterPlayers.filter((p) => {
        const nameMatch = p.name.toLowerCase().includes(trimmedQuery);
        const usernameMatch = p.username ? p.username.toLowerCase().includes(trimmedQuery) : false;
        return nameMatch || usernameMatch;
      })
    : rosterPlayers;

  const numericScore = partnerScoreInput.trim() === "" ? 0 : Number(partnerScoreInput);
  const safeScore = Number.isFinite(numericScore) ? numericScore : 0;

  const numericAttempts =
    partnerAttemptsInput.trim() === "" ? defaultAttempts : Number(partnerAttemptsInput);
  const safeAttempts =
    Number.isFinite(numericAttempts) && numericAttempts >= 1 ? numericAttempts : Math.max(1, defaultAttempts);

  const stepScore = (delta: number) => {
    const rawNext = Math.max(0, Math.round((safeScore + delta) * 10) / 10);
    const clamped = isAccuracy ? Math.min(safeAttempts, rawNext) : rawNext;
    onChangePartnerScore(String(clamped));
  };

  const stepAttempts = (delta: number) => {
    const nextAttempts = Math.max(1, Math.round(safeAttempts + delta));
    onChangePartnerAttempts(String(nextAttempts));
    if (safeScore > nextAttempts) {
      onChangePartnerScore(String(nextAttempts));
    }
  };

  const handlePickPlayer = (playerId: string) => {
    onSelectPartner(playerId);
    setQuery("");
    setIsSearching(false);
  };

  const showSearchInput = isSearching || !selectedPartner;

  return (
    <div
      data-testid={`partner-score-card-${challenge.id}`}
      className="rounded-2xl border-2 border-black bg-white overflow-hidden divide-y divide-black/15"
    >
      {/* Top row: Partner label + searchable selector + clear button */}
      <div className="flex items-center gap-2.5 px-3.5 py-2.5 bg-canvas">
        <label
          htmlFor={`partner-search-${challenge.id}`}
          className="text-xs font-extrabold uppercase tracking-wider text-neutral-600 shrink-0"
        >
          Partner
        </label>

        {showSearchInput ? (
          <div className="relative flex-1 min-w-0">
            <SearchIcon className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-neutral-500" />
            <input
              ref={searchInputRef}
              id={`partner-search-${challenge.id}`}
              type="search"
              role="combobox"
              aria-expanded={true}
              aria-controls={`partner-listbox-${challenge.id}`}
              aria-label="Search partner"
              placeholder="Search partner..."
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setHighlightedIndex(0);
              }}
              onKeyDown={(e) => {
                if (e.key === "ArrowDown") {
                  e.preventDefault();
                  if (filteredPlayers.length > 0) {
                    setHighlightedIndex((prev) => (prev + 1) % filteredPlayers.length);
                  }
                } else if (e.key === "ArrowUp") {
                  e.preventDefault();
                  if (filteredPlayers.length > 0) {
                    setHighlightedIndex((prev) => (prev - 1 + filteredPlayers.length) % filteredPlayers.length);
                  }
                } else if (e.key === "Enter" && filteredPlayers.length > 0) {
                  e.preventDefault();
                  const target = filteredPlayers[Math.min(highlightedIndex, filteredPlayers.length - 1)];
                  if (target) handlePickPlayer(target.id);
                } else if (e.key === "Escape") {
                  if (selectedPartner) {
                    setQuery("");
                    setIsSearching(false);
                  } else {
                    onClearPartner();
                  }
                }
              }}
              className="w-full min-h-[36px] rounded-xl border border-black/20 bg-white pl-9 pr-3 text-base sm:text-sm font-bold text-black placeholder:font-medium placeholder:text-neutral-500 focus:border-black focus:outline-none"
            />
          </div>
        ) : (
          <button
            type="button"
            id={`partner-search-${challenge.id}`}
            data-testid={`partner-picker-trigger-${challenge.id}`}
            onClick={() => {
              setQuery("");
              setIsSearching(true);
            }}
            className="relative flex-1 min-w-0 min-h-[36px] flex items-center rounded-xl border border-black/15 bg-white pl-3 pr-9 text-left text-sm font-bold text-black hover:border-black/40 transition-colors cursor-pointer touch-manipulation select-none"
          >
            <span className="truncate">
              {selectedPartner.name}
              {selectedPartner.username ? ` (@${selectedPartner.username})` : ""}
            </span>
            <ChevronDownIcon className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 text-neutral-600" />
          </button>
        )}

        <button
          type="button"
          data-testid={`clear-partner-btn-${challenge.id}`}
          aria-label="Remove partner"
          onClick={onClearPartner}
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-neutral-600 hover:bg-black/10 hover:text-black transition-colors cursor-pointer touch-manipulation select-none"
        >
          <XIcon className="h-4 w-4" />
        </button>
      </div>

      {/* Searchable partner list (shown while searching or before a partner is chosen) */}
      {showSearchInput && (
        <ul
          id={`partner-listbox-${challenge.id}`}
          role="listbox"
          aria-label="Select partner"
          className="max-h-40 overflow-y-auto divide-y divide-black/10 bg-white"
        >
          {filteredPlayers.length === 0 ? (
            <li className="px-3.5 py-2.5 text-xs font-semibold text-neutral-600">
              No matching players
            </li>
          ) : (
            filteredPlayers.map((player, idx) => {
              const isSelected = player.id === selectedPartnerId;
              const isHighlighted = idx === Math.min(highlightedIndex, filteredPlayers.length - 1);
              return (
                <li key={player.id} role="presentation">
                  <button
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    onClick={() => handlePickPlayer(player.id)}
                    onMouseEnter={() => setHighlightedIndex(idx)}
                    className={`w-full min-h-11 px-3.5 py-2 text-left text-sm flex items-center justify-between gap-2 transition-colors cursor-pointer touch-manipulation select-none ${
                      isSelected
                        ? "bg-accent/30 font-extrabold text-black"
                        : isHighlighted
                        ? "bg-canvas font-bold text-black"
                        : "hover:bg-canvas font-bold text-black"
                    }`}
                  >
                    <span className="truncate">{player.name}</span>
                    {player.username && (
                      <span className="text-xs font-semibold text-neutral-600 shrink-0">
                        @{player.username}
                      </span>
                    )}
                  </button>
                </li>
              );
            })
          )}
        </ul>
      )}

      {/* Bottom row: Concise unit label + compact stepper (shown once a partner is chosen) */}
      {selectedPartner && (
        <div className="bg-white px-3.5 py-2.5 space-y-2">
          <div className="flex items-center justify-between gap-3">
            <label
              htmlFor={`partner-score-${challenge.id}`}
              className="text-sm font-extrabold text-black truncate"
            >
              {isAccuracy ? "Made" : unitLabel}
            </label>
            <div className="flex items-stretch rounded-xl border-2 border-black bg-white overflow-hidden shrink-0">
              <button
                type="button"
                aria-label={`Decrease partner ${isAccuracy ? "made" : unitLabel.toLowerCase()}`}
                onClick={() => stepScore(-1)}
                className="w-9 h-9 bg-canvas hover:bg-neutral-200 active:bg-neutral-300 border-r-2 border-black font-black text-base text-black flex items-center justify-center cursor-pointer touch-manipulation select-none"
              >
                −
              </button>
              <input
                id={`partner-score-${challenge.id}`}
                type="number"
                inputMode={isTimed ? "decimal" : "numeric"}
                pattern={isTimed ? undefined : "[0-9]*"}
                min={0}
                max={isAccuracy ? safeAttempts : undefined}
                step={isTimed ? 0.1 : 1}
                value={partnerScoreInput}
                onChange={(e) => onChangePartnerScore(e.target.value)}
                className="w-14 h-9 text-center font-display text-lg font-black text-black bg-white tabular-nums focus:outline-none focus:bg-surface"
              />
              <button
                type="button"
                aria-label={`Increase partner ${isAccuracy ? "made" : unitLabel.toLowerCase()}`}
                onClick={() => stepScore(1)}
                className="w-9 h-9 bg-canvas hover:bg-neutral-200 active:bg-neutral-300 border-l-2 border-black font-black text-base text-black flex items-center justify-center cursor-pointer touch-manipulation select-none"
              >
                +
              </button>
            </div>
          </div>

          {isAccuracy && (
            <div className="flex items-center justify-between gap-3 pt-2 border-t border-black/10">
              <label
                htmlFor={`partner-attempts-${challenge.id}`}
                className="text-sm font-extrabold text-black truncate"
              >
                Attempts
              </label>
              <div className="flex items-stretch rounded-xl border-2 border-black bg-white overflow-hidden shrink-0">
                <button
                  type="button"
                  aria-label="Decrease partner attempts"
                  onClick={() => stepAttempts(-1)}
                  className="w-9 h-9 bg-canvas hover:bg-neutral-200 active:bg-neutral-300 border-r-2 border-black font-black text-base text-black flex items-center justify-center cursor-pointer touch-manipulation select-none"
                >
                  −
                </button>
                <input
                  id={`partner-attempts-${challenge.id}`}
                  type="number"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  min={1}
                  aria-label="Partner total attempts"
                  value={partnerAttemptsInput === "" ? String(safeAttempts) : partnerAttemptsInput}
                  onChange={(e) => onChangePartnerAttempts(e.target.value)}
                  className="w-14 h-9 text-center font-display text-lg font-black text-black bg-white tabular-nums focus:outline-none focus:bg-surface"
                />
                <button
                  type="button"
                  aria-label="Increase partner attempts"
                  onClick={() => stepAttempts(1)}
                  className="w-9 h-9 bg-canvas hover:bg-neutral-200 active:bg-neutral-300 border-l-2 border-black font-black text-base text-black flex items-center justify-center cursor-pointer touch-manipulation select-none"
                >
                  +
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
