"use client";

import { useEffect, useMemo, useState } from "react";
import {
  listSharedGroupGuestsAction,
  listSuggestedPlayersForGroupAction,
  searchPlayersByUsernameAction,
  type SearchPlayerResult,
} from "@/app/actions/players";
import type { PlayerRecord, SharedGroupGuestSummary } from "@/lib/domain/types";
import { AddGuestForm } from "@/components/players/add-guest-form";
import { SegmentedTabs } from "@/components/ui/segmented-tabs";
import { BottomSheet } from "@/components/ui/bottom-sheet";
import { ShowMoreToggle } from "@/components/ui/show-more-toggle";
import { getAvatarBgClass } from "@/lib/domain/avatar";
import { formatDupr } from "@/lib/domain/rating-display";
import {
  CheckIcon,
  HandshakeIcon,
  LockIcon,
  SearchIcon,
  UserPlusIcon,
  UserRoundIcon,
} from "@/components/ui/icons";

export type AddPlayerResult = { readonly ok: true } | { readonly ok: false; readonly error: string };

export interface AddGuestInput {
  readonly name: string;
  readonly gender: "male" | "female";
  readonly rating: number;
}

export interface AddPlayerSheetProps {
  readonly isOpen: boolean;
  readonly onClose: () => void;
  readonly groupId: string;
  /** "roster" adds to the group roster; "session" checks players into an Open Play session. */
  readonly mode: "roster" | "session";
  /** Registered-account search and guests from other groups need organizer rights. */
  readonly canManageAccounts?: boolean;
  readonly initialAddMode?: "search" | "guest";
  readonly initialSearchUsername?: string;
  readonly initialSearchResults?: readonly SearchPlayerResult[];
  /** Session mode: group members who are not checked in yet. */
  readonly rosterPlayers?: readonly PlayerRecord[];
  /** Hide ratings of players whose rating is private to the viewer. */
  readonly canViewRating?: (player: PlayerRecord) => boolean;
  readonly onAddRosterPlayer?: (player: PlayerRecord) => Promise<AddPlayerResult>;
  readonly onAddAccount: (account: SearchPlayerResult) => Promise<AddPlayerResult>;
  readonly onAddSharedGuest: (guest: SharedGroupGuestSummary) => Promise<AddPlayerResult>;
  readonly onAddGuest: (input: AddGuestInput) => Promise<AddPlayerResult>;
  /** Enter in the search box with an exact username that isn't in the results. */
  readonly onAddByUsername?: (username: string) => Promise<AddPlayerResult>;
}

const SECTION_LIMIT = 5;

type AddButtonState = "idle" | "adding" | "added" | "disabled";

function AddButton({
  state,
  disabledLabel,
  onClick,
}: {
  readonly state: AddButtonState;
  readonly disabledLabel?: string;
  readonly onClick: () => void;
}) {
  const base =
    "shrink-0 rounded-xl border-2 border-black px-3 py-1.5 text-xs font-black inline-flex items-center gap-1 touch-manipulation";
  if (state === "added") {
    return (
      <button type="button" disabled className={`${base} bg-neutral-200 text-neutral-600 border-neutral-400 opacity-70 cursor-default`}>
        <CheckIcon className="h-3 w-3 shrink-0" />
        <span>Added</span>
      </button>
    );
  }
  if (state === "disabled") {
    return (
      <button type="button" disabled className={`${base} bg-neutral-200 text-neutral-600 border-neutral-400 cursor-default`}>
        <span>{disabledLabel}</span>
        <CheckIcon className="h-3 w-3 shrink-0" />
      </button>
    );
  }
  return (
    <button
      type="button"
      disabled={state === "adding"}
      onClick={onClick}
      className={`${base} bg-accent text-black shadow-[2px_2px_0px_0px_#000] hover:bg-accent-hover active:translate-x-[1px] active:translate-y-[1px] disabled:opacity-60 cursor-pointer`}
    >
      {state === "adding" ? "Adding…" : "+ Add"}
    </button>
  );
}

function Avatar({ label }: { readonly label: string }) {
  const initials = label
    .split(" ")
    .map((n) => n[0])
    .filter(Boolean)
    .slice(0, 2)
    .join("")
    .toUpperCase();
  return (
    <div
      className={`w-9 h-9 rounded-full border-2 border-black ${getAvatarBgClass(label)} flex items-center justify-center font-black text-xs text-black shrink-0 select-none`}
    >
      {initials || <UserRoundIcon className="w-4 h-4 text-black" />}
    </div>
  );
}

function Section({
  title,
  total,
  forceExpanded,
  testId,
  children,
}: {
  readonly title: string;
  readonly total: number;
  readonly forceExpanded: boolean;
  readonly testId: string;
  readonly children: (visibleCount: number) => React.ReactNode;
}) {
  const [expanded, setExpanded] = useState(false);
  if (total === 0) return null;
  const canCollapse = !forceExpanded && total > SECTION_LIMIT;
  const visible = canCollapse && !expanded ? SECTION_LIMIT : total;
  return (
    <section className="space-y-2" data-testid={testId} aria-label={title}>
      <h3 className="text-xs font-black uppercase tracking-wide text-neutral-700">{title}</h3>
      <ul className="rounded-2xl border-2 border-black bg-white divide-y divide-neutral-200">
        {children(visible)}
      </ul>
      {canCollapse && (
        <ShowMoreToggle
          variant="block"
          expanded={expanded}
          onToggle={() => setExpanded((prev) => !prev)}
          collapsedLabel={`Show all (${total})`}
          testId={`${testId}-toggle`}
        />
      )}
    </section>
  );
}

const ROW_CLASS = "flex items-center justify-between gap-2.5 px-3.5 py-2.5";

function AddPlayerSheetBody({
  groupId,
  mode,
  canManageAccounts = true,
  initialAddMode = "search",
  initialSearchUsername = "",
  initialSearchResults = [],
  rosterPlayers = [],
  canViewRating,
  onAddRosterPlayer,
  onAddAccount,
  onAddSharedGuest,
  onAddGuest,
  onAddByUsername,
}: Omit<AddPlayerSheetProps, "isOpen" | "onClose">) {
  const [addMode, setAddMode] = useState<"search" | "guest">(initialAddMode);
  const [query, setQuery] = useState(initialSearchUsername);
  const [searchResults, setSearchResults] = useState<readonly SearchPlayerResult[]>(initialSearchResults);
  const [searchHasRun, setSearchHasRun] = useState(initialSearchResults.length > 0);
  const [isSearching, setIsSearching] = useState(false);
  const [suggested, setSuggested] = useState<readonly SearchPlayerResult[]>([]);
  const [loadingSuggested, setLoadingSuggested] = useState(false);
  const [sharedGuests, setSharedGuests] = useState<readonly SharedGroupGuestSummary[]>([]);
  const [pendingKey, setPendingKey] = useState<string | null>(null);
  const [addedKeys, setAddedKeys] = useState<ReadonlySet<string>>(() => new Set());
  const [error, setError] = useState<string | null>(null);

  const [guestName, setGuestName] = useState("");
  const [guestGender, setGuestGender] = useState<"male" | "female">("male");
  const [guestRating, setGuestRating] = useState(3.5);
  const [guestSaving, setGuestSaving] = useState(false);
  const [guestNotice, setGuestNotice] = useState<string | null>(null);

  useEffect(() => {
    if (!canManageAccounts) return;
    let active = true;
    void (async () => {
      setLoadingSuggested(true);
      try {
        const res = await listSuggestedPlayersForGroupAction(groupId);
        if (active && res.ok) setSuggested(res.data);
      } catch {
        // Suggestions are optional.
      } finally {
        if (active) setLoadingSuggested(false);
      }
    })();
    listSharedGroupGuestsAction(groupId)
      .then((res) => {
        if (active && res.ok) setSharedGuests(res.data);
      })
      .catch(() => {
        // Non-blocking suggestion load.
      });
    return () => {
      active = false;
    };
  }, [groupId, canManageAccounts]);

  const trimmedQuery = query.replace(/^@/, "").trim();
  useEffect(() => {
    if (!canManageAccounts || trimmedQuery.length < 2) return;
    let cancelled = false;
    const timer = setTimeout(async () => {
      setIsSearching(true);
      try {
        const res = await searchPlayersByUsernameAction({ query: trimmedQuery, groupId });
        if (!cancelled) {
          setSearchResults(res.ok ? res.data : []);
          setSearchHasRun(true);
        }
      } catch {
        if (!cancelled) {
          setSearchResults([]);
          setSearchHasRun(true);
        }
      } finally {
        if (!cancelled) setIsSearching(false);
      }
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [trimmedQuery, groupId, canManageAccounts]);

  const isSearchActive = trimmedQuery.length >= 2 && searchHasRun;
  const q = query.trim().toLowerCase().replace(/^@/, "");

  const run = async (key: string, action: () => Promise<AddPlayerResult>) => {
    setPendingKey(key);
    setError(null);
    try {
      const res = await action();
      if (res.ok) {
        setAddedKeys((prev) => new Set(prev).add(key));
      } else {
        setError(res.error);
      }
    } catch {
      setError("Failed to add player.");
    } finally {
      setPendingKey(null);
    }
  };

  const submitSearch = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!trimmedQuery || pendingKey) return;
    const match = searchResults.find((r) => r.username.toLowerCase() === trimmedQuery.toLowerCase());
    if (match?.alreadyInGroup) {
      setError("Player is already on the roster.");
      return;
    }
    const handler = match ? () => onAddAccount(match) : onAddByUsername ? () => onAddByUsername(trimmedQuery) : null;
    if (!handler) return;
    setPendingKey("submit");
    setError(null);
    try {
      const res = await handler();
      if (res.ok) {
        if (match) setAddedKeys((prev) => new Set(prev).add(`account:${match.accountId}`));
        setQuery("");
        setSearchResults([]);
        setSearchHasRun(false);
      } else {
        setError(res.error);
      }
    } catch {
      setError("Failed to add player.");
    } finally {
      setPendingKey(null);
    }
  };

  const stateFor = (key: string): AddButtonState =>
    addedKeys.has(key) ? "added" : pendingKey === key ? "adding" : "idle";

  // Snapshot at open: players added this pass leave `rosterPlayers` but keep their "Added" row.
  const [initialMembers] = useState(rosterPlayers);
  const memberRowsWithAdded = useMemo(() => {
    if (mode !== "session") return [];
    return initialMembers.filter((p) => {
      if (!q) return true;
      return p.name.toLowerCase().includes(q) || (p.username ?? "").toLowerCase().includes(q);
    });
  }, [mode, initialMembers, q]);

  const accounts = (isSearchActive ? searchResults : suggested).filter(
    (a) => mode !== "session" || !a.alreadyInGroup,
  );
  const guests = q
    ? sharedGuests.filter(
        (g) => g.name.toLowerCase().includes(q) || g.sourceGroupName.toLowerCase().includes(q),
      )
    : sharedGuests;

  const nothingToShow =
    memberRowsWithAdded.length === 0 && accounts.length === 0 && guests.length === 0;

  return (
    <>
      <h2 className="pr-14 font-display text-xl sm:text-2xl font-black uppercase text-black leading-none">
        Add Player or Guest
      </h2>

      <SegmentedTabs
        ariaLabel="Add player mode"
        size="sm"
        value={addMode}
        onChange={(next) => {
          setAddMode(next);
          setError(null);
        }}
        items={[
          {
            value: "search",
            testId: "tab-add-member",
            label: (
              <span className="inline-flex items-center justify-center gap-1.5">
                <SearchIcon className="h-3.5 w-3.5 shrink-0" />
                <span>Find Player</span>
              </span>
            ),
          },
          {
            value: "guest",
            testId: "tab-add-guest",
            label: (
              <span className="inline-flex items-center justify-center gap-1.5">
                <UserPlusIcon className="h-3.5 w-3.5 shrink-0" />
                <span>Add Guest</span>
              </span>
            ),
          },
        ]}
      />

      {addMode === "search" ? (
        <div className="space-y-4">
          <form onSubmit={submitSearch} className="relative">
            <label htmlFor="roster-player-username" className="sr-only">
              Find player by username
            </label>
            <input
              id="roster-player-username"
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
              maxLength={24}
              placeholder="Find player by username"
              autoComplete="off"
              className="w-full rounded-xl border-2 border-black bg-white px-3.5 py-2.5 text-base font-bold shadow-[2px_2px_0px_0px_#000] focus:outline-none focus:ring-2 focus:ring-inset focus:ring-black/20 placeholder:text-neutral-500"
            />
            {isSearching && (
              <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-bold text-neutral-600 motion-safe:animate-pulse">
                Searching…
              </span>
            )}
          </form>

          {mode === "session" && (
            <Section
              title="In This Group"
              total={memberRowsWithAdded.length}
              forceExpanded={false}
              testId="add-sheet-group-members"
            >
              {(visible) =>
                memberRowsWithAdded.slice(0, visible).map((p) => {
                  const key = `member:${p.id}`;
                  return (
                    <li key={p.id} className={ROW_CLASS} data-testid={`add-sheet-member-${p.id}`}>
                      <div className="flex items-center gap-2.5 min-w-0 flex-1">
                        <Avatar label={p.name} />
                        <div className="min-w-0">
                          <p className="truncate text-sm font-black text-black">{p.name}</p>
                          <p className="truncate text-xs font-bold text-neutral-600">
                            {p.username ? `@${p.username}` : ""}
                            {p.username && (!canViewRating || canViewRating(p)) ? " · " : ""}
                            {!canViewRating || canViewRating(p) ? formatDupr(p.rating) : ""}
                          </p>
                        </div>
                      </div>
                      <AddButton
                        state={stateFor(key)}
                        onClick={() => void run(key, () => onAddRosterPlayer!(p))}
                      />
                    </li>
                  );
                })
              }
            </Section>
          )}

          {canManageAccounts && (
            <>
              {!isSearchActive && loadingSuggested && suggested.length === 0 && (
                <p className="text-xs font-bold text-neutral-600">Loading players…</p>
              )}
              <Section
                title="Registered accounts"
                total={accounts.length}
                forceExpanded={false}
                testId="suggested-players-list"
              >
                {(visible) =>
                  accounts.slice(0, visible).map((result) => {
                    const primaryLabel = result.name.trim() || `@${result.username}`;
                    const key = `account:${result.accountId}`;
                    return (
                      <li key={result.accountId} className={ROW_CLASS}>
                        <div className="flex items-center gap-2.5 min-w-0 flex-1">
                          <Avatar label={result.name.trim() || result.username} />
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <span className="text-sm font-black text-black truncate">{primaryLabel}</span>
                              {result.isRestricted && (
                                <span className="inline-flex items-center gap-1 text-xs font-bold text-neutral-600 shrink-0">
                                  <LockIcon className="h-3 w-3 shrink-0" />
                                  <span>Private</span>
                                </span>
                              )}
                            </div>
                            <div className="flex items-center gap-1.5 text-xs font-bold text-neutral-600 truncate">
                              <span className="truncate">@{result.username}</span>
                              {!result.isRestricted && result.rating !== undefined && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span>{formatDupr(result.rating)}</span>
                                </>
                              )}
                              {!result.isRestricted && result.bestPartner && (
                                <span className="hidden sm:inline-flex items-center gap-1 text-amber-700 truncate">
                                  <span>·</span>
                                  <HandshakeIcon className="h-3 w-3 shrink-0" />
                                  <span>
                                    Best: @{result.bestPartner.username} (
                                    {result.bestPartner.synergyScore > 0
                                      ? `+${result.bestPartner.synergyScore}%`
                                      : `${result.bestPartner.synergyScore}%`}
                                    )
                                  </span>
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                        <AddButton
                          state={result.alreadyInGroup ? "disabled" : stateFor(key)}
                          disabledLabel="In Roster"
                          onClick={() => void run(key, () => onAddAccount(result))}
                        />
                      </li>
                    );
                  })
                }
              </Section>

              <Section
                title="Guests from your other groups"
                total={guests.length}
                forceExpanded={false}
                testId="add-sheet-shared-guests"
              >
                {(visible) =>
                  guests.slice(0, visible).map((guest) => {
                    const key = `guest:${guest.guestAccountId}`;
                    return (
                      <li key={guest.guestAccountId} className={ROW_CLASS}>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-black text-black">{guest.name}</p>
                          <p className="truncate text-xs font-bold text-neutral-600">
                            {guest.sourceGroupName} · {formatDupr(guest.rating)}
                          </p>
                        </div>
                        <AddButton
                          state={stateFor(key)}
                          onClick={() => void run(key, () => onAddSharedGuest(guest))}
                        />
                      </li>
                    );
                  })
                }
              </Section>
            </>
          )}

          {nothingToShow && !loadingSuggested && !isSearching && (
            <p className="rounded-2xl border-2 border-black bg-white p-4 text-center text-xs font-bold text-neutral-600">
              {isSearchActive
                ? `No players found matching “${query.trim()}”.`
                : mode === "session"
                  ? "Everyone in the group is already checked in. Search for a player or add a guest."
                  : "Type a name or @username to find players."}
            </p>
          )}
        </div>
      ) : (
        <div className="space-y-2">
          <AddGuestForm
            guestName={guestName}
            onGuestNameChange={(v) => {
              setGuestName(v);
              if (guestNotice) setGuestNotice(null);
            }}
            guestGender={guestGender}
            onGuestGenderChange={setGuestGender}
            guestRating={guestRating}
            onGuestRatingChange={setGuestRating}
            onSubmit={(e) => {
              e.preventDefault();
              const name = guestName.trim();
              if (!name || guestSaving) return;
              setGuestSaving(true);
              setError(null);
              void onAddGuest({ name, gender: guestGender, rating: guestRating })
                .then((res) => {
                  if (res.ok) {
                    setGuestNotice(`Added ${name}.`);
                    setGuestName("");
                    setGuestGender("male");
                    setGuestRating(3.5);
                  } else {
                    setError(res.error);
                  }
                })
                .catch(() => setError("Failed to add guest player."))
                .finally(() => setGuestSaving(false));
            }}
            isSubmitting={guestSaving}
            showRosterNote={mode === "session"}
            nameInputId={mode === "session" ? "guest-name-input" : "guest-player-name"}
            ratingId={mode === "session" ? "guest-rating-slider" : "guest-player-rating"}
            ratingTestId={mode === "session" ? "guest-rating-slider" : "guest-player-rating"}
          />
          {guestNotice && (
            <p role="status" className="text-center text-xs font-bold text-neutral-700">
              ✓ {guestNotice}
            </p>
          )}
        </div>
      )}

      {error && (
        <p role="alert" className="text-xs font-bold text-red-600">
          {error}
        </p>
      )}
    </>
  );
}

/**
 * Shared "Add Player or Guest" bottom sheet used by the group roster and by
 * Open Play check-ins. The body unmounts on close, so each open starts fresh.
 */
export function AddPlayerSheet({ isOpen, onClose, ...bodyProps }: AddPlayerSheetProps) {
  return (
    <BottomSheet
      isOpen={isOpen}
      onClose={onClose}
      ariaLabel="Add player or guest"
      closeButtonAriaLabel="Close add player dialog"
      dataTestId="add-player-sheet"
    >
      <AddPlayerSheetBody {...bodyProps} />
    </BottomSheet>
  );
}
