"use client";

import React, { useEffect, useState } from "react";
import {
  linkGuestPlayerAction,
  linkGuestToGuestAccountAction,
  listSharedGroupGuestsAction,
  resolveGuestShareLinkAction,
  searchPlayersByUsernameAction,
  type ResolvedGuestProfileSummary,
  type SearchPlayerResult,
} from "@/app/actions/players";
import type { PlayerRecord, SharedGroupGuestSummary } from "@/lib/domain/types";
import { formatDupr } from "@/lib/domain/rating-display";
import { LockIcon, CheckIcon, XIcon } from "@/components/ui/icons";

export interface LinkGuestModalProps {
  isOpen: boolean;
  onClose: () => void;
  guestPlayer: PlayerRecord | null;
  groupId: string;
  allPlayers?: readonly PlayerRecord[];
  onLinked?: (linkedAccountName: string) => void;
}

type LinkTab = "public" | "guest";

export function LinkGuestModal({
  isOpen,
  onClose,
  guestPlayer,
  groupId,
  allPlayers = [],
  onLinked,
}: LinkGuestModalProps) {
  const [activeTab, setActiveTab] = useState<LinkTab>("public");

  // Public account search state
  const [query, setQuery] = useState("");
  const [searchResults, setSearchResults] = useState<readonly SearchPlayerResult[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [searchHasRun, setSearchHasRun] = useState(false);

  // Guest profile linking state
  const [sharedGuests, setSharedGuests] = useState<readonly SharedGroupGuestSummary[]>([]);
  const [sharedGuestsLoaded, setSharedGuestsLoaded] = useState(false);
  const [shareLinkInput, setShareLinkInput] = useState("");
  const [resolvedGuest, setResolvedGuest] = useState<ResolvedGuestProfileSummary | null>(null);
  const [resolvingShareLink, setResolvingShareLink] = useState(false);

  // Shared link action state
  const [pendingGuestMerge, setPendingGuestMerge] = useState<{
    targetGuestAccountId: string;
    label: string;
    targetInitialRating: number;
  } | null>(null);
  const [startingRatingSource, setStartingRatingSource] = useState<"source" | "target">("target");
  const [isLinking, setIsLinking] = useState(false);
  const [linkingTargetId, setLinkingTargetId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Handle escape key
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  // Live debounced search for claimed/public accounts
  useEffect(() => {
    if (!isOpen || activeTab !== "public") return;
    const trimmed = query.replace(/^@/, "").trim();
    if (trimmed.length < 2) {
      return;
    }

    let cancelled = false;
    const timer = setTimeout(async () => {
      setIsSearching(true);
      setError(null);
      try {
        const res = await searchPlayersByUsernameAction({ query: trimmed, groupId });
        if (!cancelled) {
          if (res.ok) {
            setSearchResults(res.data);
          } else {
            setSearchResults([]);
          }
          setSearchHasRun(true);
        }
      } catch {
        if (!cancelled) {
          setSearchResults([]);
          setSearchHasRun(true);
        }
      } finally {
        if (!cancelled) {
          setIsSearching(false);
        }
      }
    }, 250);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query, groupId, isOpen, activeTab]);

  // Load shared-group guests when Guest Profile tab is opened
  useEffect(() => {
    if (!isOpen || activeTab !== "guest" || sharedGuestsLoaded) return;
    let cancelled = false;
    listSharedGroupGuestsAction(groupId)
      .then((res) => {
        if (cancelled) return;
        if (res.ok) {
          setSharedGuests(res.data);
        }
        setSharedGuestsLoaded(true);
      })
      .catch(() => {
        if (!cancelled) setSharedGuestsLoaded(true);
      });
    return () => {
      cancelled = true;
    };
  }, [isOpen, activeTab, groupId, sharedGuestsLoaded]);

  if (!isOpen || !guestPlayer) return null;

  const sharedGuestsLoading = activeTab === "guest" && !sharedGuestsLoaded;

  const sameGroupOtherGuests = allPlayers.filter(
    (p) =>
      !p.accountId &&
      p.active &&
      p.id !== guestPlayer.id &&
      Boolean(p.guestAccountId) &&
      p.guestAccountId !== guestPlayer.guestAccountId,
  );

  const filteredSharedGuests = sharedGuests.filter(
    (g) => g.guestAccountId !== guestPlayer.guestAccountId,
  );

  const handleSearchSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const trimmed = query.replace(/^@/, "").trim();
    if (trimmed.length < 2) return;

    setIsSearching(true);
    setError(null);
    try {
      const res = await searchPlayersByUsernameAction({ query: trimmed, groupId });
      if (res.ok) {
        setSearchResults(res.data);
      } else {
        setSearchResults([]);
        setError(res.error ?? "Failed to search players.");
      }
      setSearchHasRun(true);
    } catch {
      setSearchResults([]);
      setError("Failed to search players.");
      setSearchHasRun(true);
    } finally {
      setIsSearching(false);
    }
  };

  const handleLinkPublicAccount = async (target: SearchPlayerResult) => {
    setIsLinking(true);
    setLinkingTargetId(target.accountId);
    setError(null);

    try {
      const result = await linkGuestPlayerAction({
        groupId,
        playerId: guestPlayer.id,
        targetAccountId: target.accountId,
      });

      if (result.ok) {
        onLinked?.(target.name || `@${target.username}`);
        onClose();
      } else {
        setError(result.error ?? "Unable to link player.");
      }
    } catch {
      setError("An unexpected error occurred while linking the player.");
    } finally {
      setIsLinking(false);
      setLinkingTargetId(null);
    }
  };

  const executeLinkGuestAccount = async (
    targetGuestAccountId: string,
    label: string,
    ratingSource: "source" | "target" = "target",
  ) => {
    setIsLinking(true);
    setLinkingTargetId(targetGuestAccountId);
    setError(null);

    try {
      const result = await linkGuestToGuestAccountAction({
        groupId,
        playerId: guestPlayer.id,
        targetGuestAccountId,
        startingRatingSource: ratingSource,
      });

      if (result.ok) {
        onLinked?.(label);
        onClose();
      } else {
        setError(result.error ?? "Unable to link guest profile.");
      }
    } catch {
      setError("An unexpected error occurred while linking the guest profile.");
    } finally {
      setIsLinking(false);
      setLinkingTargetId(null);
    }
  };

  const handleLinkGuestAccount = (
    targetGuestAccountId: string,
    label: string,
    targetInitialRating: number,
  ) => {
    if (Math.abs(targetInitialRating - guestPlayer.initialRating) > 0.001) {
      setPendingGuestMerge({ targetGuestAccountId, label, targetInitialRating });
      setStartingRatingSource("target");
      setError(null);
      return;
    }
    void executeLinkGuestAccount(targetGuestAccountId, label, "target");
  };

  const handleResolveShareLink = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const trimmed = shareLinkInput.trim();
    if (!trimmed) return;
    setResolvingShareLink(true);
    setError(null);
    setResolvedGuest(null);
    try {
      const res = await resolveGuestShareLinkAction({ input: trimmed });
      if (res.ok) {
        if (res.data.guestAccountId === guestPlayer.guestAccountId) {
          setError("That link already belongs to this guest.");
        } else {
          setResolvedGuest(res.data);
        }
      } else {
        setError(res.error);
      }
    } catch {
      setError("Failed to look up guest profile link.");
    } finally {
      setResolvingShareLink(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="link-guest-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="relative w-full max-w-md rounded-3xl border-[3px] border-black bg-[#FFFDF7] p-6 text-black sm:p-7 space-y-4 max-h-[90vh] overflow-y-auto">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close dialog"
          className="absolute top-4 right-4 flex h-9 w-9 items-center justify-center rounded-full border-2 border-black bg-white hover:bg-[#fde047] cursor-pointer"
        >
          <XIcon className="h-4 w-4" />
        </button>

        <div className="space-y-1 pr-6 text-left">
          <h2
            id="link-guest-title"
            className="font-display text-2xl font-black tracking-tight text-black"
          >
            Link {guestPlayer.name}
          </h2>
          <p className="text-xs font-bold text-neutral-600">
            Connect {guestPlayer.name} to a registered player account or merge with another guest profile.
          </p>
        </div>

        {/* Mode Tabs */}
        <div role="tablist" aria-label="Link target type" className="grid grid-cols-2 gap-2">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "public"}
            onClick={() => {
              setActiveTab("public");
              setPendingGuestMerge(null);
              setError(null);
            }}
            className={`rounded-xl border-2 border-black px-3 py-2 text-xs font-black transition-colors cursor-pointer ${
              activeTab === "public"
                ? "bg-[#ccff00] text-black shadow-[2px_2px_0px_0px_#000]"
                : "bg-white text-neutral-700 hover:bg-neutral-50"
            }`}
          >
            Public Account
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "guest"}
            onClick={() => {
              setActiveTab("guest");
              setError(null);
            }}
            className={`rounded-xl border-2 border-black px-3 py-2 text-xs font-black transition-colors cursor-pointer ${
              activeTab === "guest"
                ? "bg-[#ccff00] text-black shadow-[2px_2px_0px_0px_#000]"
                : "bg-white text-neutral-700 hover:bg-neutral-50"
            }`}
          >
            Guest Profile
          </button>
        </div>

        {error && (
          <p role="alert" className="rounded-xl border-2 border-red-500 bg-red-50 p-2.5 text-xs font-bold text-red-600">
            {error}
          </p>
        )}

        {activeTab === "public" ? (
          <>
            <form onSubmit={handleSearchSubmit} className="space-y-2">
              <p className="text-[11px] font-bold text-neutral-600">
                Linking to a public account uses that account&apos;s starting rating and replays games.
              </p>
              <label htmlFor="link-player-search-input" className="sr-only">
                Search players by username or name
              </label>
              <div className="relative flex gap-2">
                <div className="relative flex-1">
                  <input
                    id="link-player-search-input"
                    type="text"
                    autoComplete="off"
                    value={query}
                    onChange={(e) => {
                      const val = e.target.value;
                      setQuery(val);
                      if (error) setError(null);
                      if (val.replace(/^@/, "").trim().length < 2) {
                        setSearchResults([]);
                        setSearchHasRun(false);
                        setIsSearching(false);
                      }
                    }}
                    placeholder="Search username or name…"
                    className="w-full rounded-xl border-2 border-black bg-white px-3 py-2 text-sm font-bold focus:outline-none"
                    autoFocus
                  />
                  {isSearching && (
                    <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-bold text-neutral-600 motion-safe:animate-pulse">
                      Searching…
                    </span>
                  )}
                </div>
                <button
                  type="submit"
                  disabled={isSearching || query.replace(/^@/, "").trim().length < 2}
                  className="rounded-xl border-2 border-black bg-black px-4 py-2 text-sm font-bold text-white shadow-[2px_2px_0px_0px_#000] active:translate-x-[1px] active:translate-y-[1px] disabled:opacity-60 cursor-pointer"
                >
                  Search
                </button>
              </div>
            </form>

            <div className="space-y-2">
              {searchResults.length > 0 ? (
                <ul className="space-y-2" aria-label="Search results">
                  {searchResults.map((player) => {
                    const isLinkingThis = isLinking && linkingTargetId === player.accountId;
                    return (
                      <li
                        key={player.accountId}
                        className="flex items-center justify-between gap-3 rounded-2xl border-2 border-black bg-white p-3"
                      >
                        <div className="min-w-0 flex-1 space-y-0.5 text-left">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span className="truncate font-black text-sm text-black">
                              {player.name}
                            </span>
                            {player.isRestricted && (
                              <LockIcon className="h-3.5 w-3.5 shrink-0 text-neutral-600" />
                            )}
                          </div>
                          <p className="truncate text-xs font-bold text-neutral-600">
                            @{player.username}
                            {!player.isRestricted && player.rating !== undefined && player.rating !== null && (
                              <> · {formatDupr(player.rating)}</>
                            )}
                          </p>
                          {player.alreadyInGroup && (
                            <p className="text-[11px] font-bold text-neutral-600">
                              In Roster — will merge games
                            </p>
                          )}
                        </div>
                        <button
                          type="button"
                          data-testid={`link-target-${player.username}`}
                          disabled={isLinking}
                          onClick={() => handleLinkPublicAccount(player)}
                          className="shrink-0 inline-flex items-center gap-1 rounded-xl border-2 border-black bg-[#ccff00] px-3 py-1.5 text-xs font-black text-black shadow-[2px_2px_0px_0px_#000] active:translate-x-[1px] active:translate-y-[1px] disabled:opacity-60 cursor-pointer"
                        >
                          {isLinkingThis ? (
                            "Linking…"
                          ) : (
                            <>
                              <CheckIcon className="h-3.5 w-3.5" />
                              <span>{player.alreadyInGroup ? "Merge" : "Link"}</span>
                            </>
                          )}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              ) : searchHasRun && !isSearching ? (
                <p className="rounded-xl border-2 border-dashed border-neutral-300 p-4 text-center text-xs font-bold text-neutral-600">
                  No player accounts found matching &ldquo;{query.trim()}&rdquo;.
                </p>
              ) : (
                <p className="text-center text-xs font-bold text-neutral-500 py-2">
                  Type at least 2 characters to search public accounts.
                </p>
              )}
            </div>
          </>
        ) : pendingGuestMerge ? (
          <div className="space-y-4 rounded-2xl border-2 border-black bg-white p-4">
            <div className="space-y-1 text-left">
              <h3 className="text-base font-black text-black">Choose starting rating</h3>
              <p className="text-xs font-bold text-neutral-600">
                {guestPlayer.name} and {pendingGuestMerge.label} have different starting ratings. Pick which starting rating to keep when replaying their combined games.
              </p>
            </div>
            <div className="space-y-2" role="radiogroup" aria-label="Starting rating to keep">
              <label
                className={`flex items-center gap-3 rounded-xl border-2 border-black p-3 cursor-pointer ${
                  startingRatingSource === "source" ? "bg-[#ccff00]" : "bg-[#FFFDF7] hover:bg-neutral-50"
                }`}
              >
                <input
                  type="radio"
                  name="starting-rating-source"
                  value="source"
                  checked={startingRatingSource === "source"}
                  onChange={() => setStartingRatingSource("source")}
                  className="h-4 w-4 accent-black"
                />
                <div className="min-w-0 flex-1 text-left">
                  <p className="text-xs font-black text-black truncate">
                    Keep {guestPlayer.name}&apos;s starting rating
                  </p>
                  <p className="text-xs font-bold text-neutral-700">
                    Starting rating: {formatDupr(guestPlayer.initialRating)}
                  </p>
                </div>
              </label>
              <label
                className={`flex items-center gap-3 rounded-xl border-2 border-black p-3 cursor-pointer ${
                  startingRatingSource === "target" ? "bg-[#ccff00]" : "bg-[#FFFDF7] hover:bg-neutral-50"
                }`}
              >
                <input
                  type="radio"
                  name="starting-rating-source"
                  value="target"
                  checked={startingRatingSource === "target"}
                  onChange={() => setStartingRatingSource("target")}
                  className="h-4 w-4 accent-black"
                />
                <div className="min-w-0 flex-1 text-left">
                  <p className="text-xs font-black text-black truncate">
                    Keep {pendingGuestMerge.label}&apos;s starting rating
                  </p>
                  <p className="text-xs font-bold text-neutral-700">
                    Starting rating: {formatDupr(pendingGuestMerge.targetInitialRating)}
                  </p>
                </div>
              </label>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={isLinking}
                onClick={() =>
                  void executeLinkGuestAccount(
                    pendingGuestMerge.targetGuestAccountId,
                    pendingGuestMerge.label,
                    startingRatingSource,
                  )
                }
                className="flex-1 rounded-xl border-2 border-black bg-[#ccff00] px-4 py-2 text-xs font-black text-black shadow-[2px_2px_0px_0px_#000] active:translate-x-[1px] active:translate-y-[1px] disabled:opacity-60 cursor-pointer"
              >
                {isLinking ? "Merging…" : "Confirm Merge"}
              </button>
              <button
                type="button"
                disabled={isLinking}
                onClick={() => {
                  setPendingGuestMerge(null);
                  setError(null);
                }}
                className="rounded-xl border-2 border-black bg-white px-4 py-2 text-xs font-bold text-black hover:bg-neutral-50 disabled:opacity-60 cursor-pointer"
              >
                Go back
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            {/* Paste guest profile share link */}
            <form onSubmit={handleResolveShareLink} className="space-y-2">
              <label htmlFor="guest-share-link-input" className="block text-xs font-black text-black">
                Paste guest profile link
              </label>
              <div className="flex gap-2">
                <input
                  id="guest-share-link-input"
                  type="text"
                  autoComplete="off"
                  value={shareLinkInput}
                  onChange={(e) => {
                    setShareLinkInput(e.target.value);
                    if (error) setError(null);
                  }}
                  placeholder="https://…/guests/…"
                  className="flex-1 rounded-xl border-2 border-black bg-white px-3 py-2 text-sm font-bold focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={resolvingShareLink || !shareLinkInput.trim()}
                  className="rounded-xl border-2 border-black bg-black px-3.5 py-2 text-xs font-bold text-white shadow-[2px_2px_0px_0px_#000] disabled:opacity-60 cursor-pointer"
                >
                  {resolvingShareLink ? "Finding…" : "Find"}
                </button>
              </div>
              {resolvedGuest && (
                <div className="flex items-center justify-between gap-3 rounded-2xl border-2 border-black bg-white p-3">
                  <div className="min-w-0 flex-1 text-left">
                    <p className="truncate text-sm font-black text-black">{resolvedGuest.name}</p>
                    <p className="text-xs font-bold text-neutral-600">
                      {formatDupr(resolvedGuest.rating)} · {resolvedGuest.ratedGamesPlayed}{" "}
                      {resolvedGuest.ratedGamesPlayed === 1 ? "game" : "games"}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={isLinking}
                    onClick={() =>
                      handleLinkGuestAccount(
                        resolvedGuest.guestAccountId,
                        resolvedGuest.name,
                        resolvedGuest.initialRating,
                      )
                    }
                    className="shrink-0 rounded-xl border-2 border-black bg-[#ccff00] px-3 py-1.5 text-xs font-black text-black shadow-[2px_2px_0px_0px_#000] disabled:opacity-60 cursor-pointer"
                  >
                    {isLinking && linkingTargetId === resolvedGuest.guestAccountId
                      ? "Linking…"
                      : "Link"}
                  </button>
                </div>
              )}
            </form>

            {/* Same-group duplicate guests */}
            {sameGroupOtherGuests.length > 0 && (
              <div className="space-y-2">
                <p className="text-xs font-black text-black">Guests in this group</p>
                <ul className="space-y-2">
                  {sameGroupOtherGuests.map((other) => {
                    const targetId = other.guestAccountId!;
                    const isLinkingThis = isLinking && linkingTargetId === targetId;
                    return (
                      <li
                        key={other.id}
                        className="flex items-center justify-between gap-3 rounded-2xl border-2 border-black bg-white p-3"
                      >
                        <div className="min-w-0 flex-1 text-left">
                          <p className="truncate text-sm font-black text-black">{other.name}</p>
                          <p className="text-xs font-bold text-neutral-600">
                            {formatDupr(other.rating)} · {other.ratedGamesPlayed}{" "}
                            {other.ratedGamesPlayed === 1 ? "game" : "games"}
                          </p>
                        </div>
                        <button
                          type="button"
                          data-testid={`link-guest-target-${other.id}`}
                          disabled={isLinking}
                          onClick={() =>
                            handleLinkGuestAccount(targetId, other.name, other.initialRating)
                          }
                          className="shrink-0 rounded-xl border-2 border-black bg-[#ccff00] px-3 py-1.5 text-xs font-black text-black shadow-[2px_2px_0px_0px_#000] disabled:opacity-60 cursor-pointer"
                        >
                          {isLinkingThis ? "Merging…" : "Merge"}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}

            {/* Guests from other groups the organizer belongs to */}
            <div className="space-y-2">
              <p className="text-xs font-black text-black">Guests in your other groups</p>
              {sharedGuestsLoading ? (
                <p className="text-xs font-bold text-neutral-500">Loading guests…</p>
              ) : filteredSharedGuests.length > 0 ? (
                <ul className="space-y-2">
                  {filteredSharedGuests.map((guest) => {
                    const isLinkingThis = isLinking && linkingTargetId === guest.guestAccountId;
                    return (
                      <li
                        key={guest.guestAccountId}
                        className="flex items-center justify-between gap-3 rounded-2xl border-2 border-black bg-white p-3"
                      >
                        <div className="min-w-0 flex-1 text-left">
                          <p className="truncate text-sm font-black text-black">{guest.name}</p>
                          <p className="truncate text-xs font-bold text-neutral-600">
                            {guest.sourceGroupName} · {formatDupr(guest.rating)}
                          </p>
                        </div>
                        <button
                          type="button"
                          disabled={isLinking}
                          onClick={() =>
                            handleLinkGuestAccount(
                              guest.guestAccountId,
                              guest.name,
                              guest.initialRating,
                            )
                          }
                          className="shrink-0 rounded-xl border-2 border-black bg-[#ccff00] px-3 py-1.5 text-xs font-black text-black shadow-[2px_2px_0px_0px_#000] disabled:opacity-60 cursor-pointer"
                        >
                          {isLinkingThis ? "Linking…" : "Link"}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <p className="rounded-xl border-2 border-dashed border-neutral-300 p-3 text-center text-xs font-bold text-neutral-600">
                  No guests found in your other groups. Paste a shared guest link above to link from another organizer&apos;s group.
                </p>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
