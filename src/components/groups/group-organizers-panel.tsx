"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  addGroupOrganizerAction,
  addGroupPlayerByUsernameAction,
  removeGroupOrganizerAction,
  removeGroupPlayerAction,
  transferGroupHostAction,
} from "@/app/actions/group-organizers";
import {
  searchPlayersByUsernameAction,
  listSuggestedPlayersForGroupAction,
  listSharedGroupGuestsAction,
  addPlayerByAccountIdAction,
  addGuestAccountToGroupAction,
  createPlayerAction,
  type SearchPlayerResult,
} from "@/app/actions/players";
import { createIdempotencyKey } from "@/lib/utils/idempotency";
import type { GroupOrganizerRecord, PlayerRecord, SharedGroupGuestSummary } from "@/lib/domain/types";
import { parseProfileVisibilitySettings } from "@/lib/privacy/profile-visibility";
import { LinkGuestModal } from "./link-guest-modal";
import { EditGuestModal } from "./edit-guest-modal";
import { ConfirmGroupNameModal } from "./confirm-group-name-modal";
import { ShareGuestModal } from "@/components/players/share-guest-modal";
import { ImportPlayersPanel } from "./import-players-panel";
import { checkSessionAndRedirectIfSignedOut } from "@/lib/auth/client-session-guard";
import { usePlayerPreview } from "./player-preview-provider";
import { ConfirmDialog, RatingSlider, Toast, CustomDropdown } from "@/components/ui";
import { BottomSheet } from "@/components/ui/bottom-sheet";
import { AvatarContent } from "@/components/players/avatar-content";
import { getAvatarBgClass } from "@/lib/domain/avatar";
import { formatDupr } from "@/lib/domain/rating-display";
import {
  SearchIcon,
  UserPlusIcon,
  LockIcon,
  HandshakeIcon,
  CheckIcon,
  PinIcon,
  PinOffIcon,
  UserRoundIcon,
  ShieldMinusIcon,
  ShieldPlusIcon,
  CrownIcon,
  StarIcon,
  Trash2Icon,
  PencilIcon,
  ShareIcon,
  LinkIcon,
  ChevronDownIcon,
  ChevronRightIcon,
  ImportIcon,
} from "@/components/ui/icons";
import {
  usePinnedPlayerIds,
  togglePinnedPlayer,
  sortPlayersWithPinned,
} from "@/lib/storage/pinned-players";

export function getRemoveGuestConfirmationMessage(name: string, gamesPlayed: number): string {
  return `Are you sure you want to remove "${name}"? They have played ${gamesPlayed} ${gamesPlayed === 1 ? "game" : "games"}.`;
}

export const DISMISS_GUEST_DESC_STORAGE_KEY = "pickleball_dismiss_guest_desc";

export function getGuestDescDismissedSnapshot(): boolean {
  try {
    if (typeof window !== "undefined" && window.sessionStorage) {
      return window.sessionStorage.getItem(DISMISS_GUEST_DESC_STORAGE_KEY) === "true";
    }
    if (typeof globalThis !== "undefined" && globalThis.sessionStorage) {
      return globalThis.sessionStorage.getItem(DISMISS_GUEST_DESC_STORAGE_KEY) === "true";
    }
  } catch {
    return false;
  }
  return false;
}

export function subscribeGuestDescDismissed(callback: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  window.addEventListener("pickleball_guest_desc_dismissed", callback);
  return () => {
    window.removeEventListener("pickleball_guest_desc_dismissed", callback);
  };
}

export function GroupOrganizersPanel({
  groupId,
  groupName = "",
  players,
  organizers,
  isHost,
  isOrganizer = false,
  initialAddMode = "search",
  initialImportOpen = false,
  initialSearchResults = [],
  initialSearchUsername = "",
  currentAccountId,
  isGroupMember = true,
}: {
  groupId: string;
  groupName?: string;
  players: readonly PlayerRecord[];
  organizers: readonly GroupOrganizerRecord[];
  isHost: boolean;
  isOrganizer?: boolean;
  initialAddMode?: "search" | "guest";
  initialImportOpen?: boolean;
  initialSearchResults?: readonly SearchPlayerResult[];
  initialSearchUsername?: string;
  currentAccountId?: string | null;
  isGroupMember?: boolean;
}) {
  const router = useRouter();
  const playerPreview = usePlayerPreview();
  const [pendingPlayerId, setPendingPlayerId] = useState<string | null>(null);
  const [linkingPlayer, setLinkingPlayer] = useState<PlayerRecord | null>(null);
  const [editingGuest, setEditingGuest] = useState<PlayerRecord | null>(null);
  const [sharingGuest, setSharingGuest] = useState<PlayerRecord | null>(null);
  const [guestToRemove, setGuestToRemove] = useState<PlayerRecord | null>(null);
  const [sharedGroupGuests, setSharedGroupGuests] = useState<readonly SharedGroupGuestSummary[]>([]);
  const [addingGuestAccountId, setAddingGuestAccountId] = useState<string | null>(null);
  const [transferTarget, setTransferTarget] = useState<PlayerRecord | null>(null);
  const [transferPending, setTransferPending] = useState(false);
  const [transferError, setTransferError] = useState<string | null>(null);

  type RosterSortOption = "name_asc" | "name_desc" | "rating_desc" | "rating_asc" | "games_desc" | "games_asc";
  type RosterFilterType = "all" | "pinned" | "organizers" | "members" | "guests";
  type RosterFilterGender = "all" | "male" | "female";

  const pinnedPlayerIds = usePinnedPlayerIds(groupId, players);
  const [searchQuery, setSearchQuery] = useState("");
  const [sortOption, setSortOption] = useState<RosterSortOption>("name_asc");
  const [filterType, setFilterType] = useState<RosterFilterType>("all");
  const [filterGender, setFilterGender] = useState<RosterFilterGender>("all");

  const pinnedCount = useMemo(
    () => players.filter((p) => pinnedPlayerIds.has(p.id)).length,
    [players, pinnedPlayerIds],
  );
  const organizerCount = useMemo(
    () => players.filter((p) => p.accountId && organizers.some((o) => o.accountId === p.accountId)).length,
    [players, organizers],
  );
  const memberCount = useMemo(
    () => players.filter((p) => Boolean(p.accountId)).length,
    [players],
  );
  const guestCount = useMemo(
    () => players.filter((p) => !p.accountId).length,
    [players],
  );
  const canViewPlayerDetails = useCallback((player: PlayerRecord) => {
    if (!player.accountId) {
      return true;
    }
    if (currentAccountId && currentAccountId === player.accountId) {
      return true;
    }
    const visibility = parseProfileVisibilitySettings(player.visibilitySettings, player.isPublic ?? true);
    if (player.isPublic === false || visibility.profile === "only_you" || visibility.ratingStats === "only_you") {
      return false;
    }
    if ((visibility.profile === "group_members" || visibility.ratingStats === "group_members") && !isGroupMember) {
      return false;
    }
    return true;
  }, [currentAccountId, isGroupMember]);

  const hasGenderData = useMemo(
    () => players.some((p) => canViewPlayerDetails(p) && Boolean(p.gender)),
    [players, canViewPlayerDetails],
  );

  const filteredAndSortedPlayers = useMemo(() => {
    const seen = new Set<string>();
    const uniquePlayers = players.filter((p) => {
      if (seen.has(p.id)) return false;
      seen.add(p.id);
      return true;
    });

    const q = searchQuery.trim().toLowerCase();
    let result = uniquePlayers;
    if (q) {
      result = result.filter((p) => {
        const organizer = p.accountId ? organizers.find((o) => o.accountId === p.accountId) : undefined;
        const uName = p.username || organizer?.username || "";
        return (
          p.name.toLowerCase().includes(q) ||
          uName.toLowerCase().includes(q.replace(/^@/, ""))
        );
      });
    }

    if (filterType === "pinned") {
      result = result.filter((p) => pinnedPlayerIds.has(p.id));
    } else if (filterType === "organizers") {
      result = result.filter((p) => p.accountId && organizers.some((o) => o.accountId === p.accountId));
    } else if (filterType === "members") {
      result = result.filter((p) => Boolean(p.accountId));
    } else if (filterType === "guests") {
      result = result.filter((p) => !p.accountId);
    }

    if (filterGender !== "all") {
      result = result.filter((p) => canViewPlayerDetails(p) && p.gender === filterGender);
    }

    const compareFn = (a: PlayerRecord, b: PlayerRecord) => {
      switch (sortOption) {
        case "name_asc":
          return a.name.localeCompare(b.name, undefined, { sensitivity: "base" });
        case "name_desc":
          return b.name.localeCompare(a.name, undefined, { sensitivity: "base" });
        case "rating_desc": {
          const aCan = canViewPlayerDetails(a);
          const bCan = canViewPlayerDetails(b);
          if (!aCan && !bCan) return a.name.localeCompare(b.name, undefined, { sensitivity: "base" });
          if (!aCan) return 1;
          if (!bCan) return -1;
          return b.rating - a.rating || a.name.localeCompare(b.name, undefined, { sensitivity: "base" });
        }
        case "rating_asc": {
          const aCan = canViewPlayerDetails(a);
          const bCan = canViewPlayerDetails(b);
          if (!aCan && !bCan) return a.name.localeCompare(b.name, undefined, { sensitivity: "base" });
          if (!aCan) return 1;
          if (!bCan) return -1;
          return a.rating - b.rating || a.name.localeCompare(b.name, undefined, { sensitivity: "base" });
        }
        case "games_desc": {
          const aCan = canViewPlayerDetails(a);
          const bCan = canViewPlayerDetails(b);
          if (!aCan && !bCan) return a.name.localeCompare(b.name, undefined, { sensitivity: "base" });
          if (!aCan) return 1;
          if (!bCan) return -1;
          return (b.ratedGamesPlayed ?? 0) - (a.ratedGamesPlayed ?? 0) || a.name.localeCompare(b.name, undefined, { sensitivity: "base" });
        }
        case "games_asc": {
          const aCan = canViewPlayerDetails(a);
          const bCan = canViewPlayerDetails(b);
          if (!aCan && !bCan) return a.name.localeCompare(b.name, undefined, { sensitivity: "base" });
          if (!aCan) return 1;
          if (!bCan) return -1;
          return (a.ratedGamesPlayed ?? 0) - (b.ratedGamesPlayed ?? 0) || a.name.localeCompare(b.name, undefined, { sensitivity: "base" });
        }
        default:
          return a.name.localeCompare(b.name, undefined, { sensitivity: "base" });
      }
    };

    return sortPlayersWithPinned(result, pinnedPlayerIds, undefined, compareFn);
  }, [players, organizers, pinnedPlayerIds, searchQuery, filterType, filterGender, sortOption, canViewPlayerDetails]);

  const mounted = useSyncExternalStore(() => () => {}, () => true, () => false);

  // Mode switch: "search" | "guest"
  const [addMode, setAddMode] = useState<"search" | "guest">(initialAddMode);
  const [isAddModalOpen, setIsAddModalOpen] = useState(
    Boolean(initialAddMode === "guest" || initialSearchUsername || initialSearchResults.length > 0),
  );
  const [isImportModalOpen, setIsImportModalOpen] = useState(initialImportOpen);
  const [isRosterExpanded, setIsRosterExpanded] = useState(false);

  // Search mode state
  const [username, setUsername] = useState(initialSearchUsername);
  const [searchResults, setSearchResults] = useState<readonly SearchPlayerResult[]>(initialSearchResults);
  const [suggestedPlayers, setSuggestedPlayers] = useState<readonly SearchPlayerResult[]>([]);
  const [loadingSuggested, setLoadingSuggested] = useState(false);
  const [isSearching, setIsSearching] = useState(false);
  const [searchHasRun, setSearchHasRun] = useState(initialSearchResults.length > 0);
  const [addingAccountId, setAddingAccountId] = useState<string | null>(null);
  const [lookupPending, setLookupPending] = useState(false);

  useEffect(() => {
    if (!isAddModalOpen || (!isHost && !isOrganizer)) return;
    let active = true;
    void (async () => {
      setLoadingSuggested(true);
      try {
        const res = await listSuggestedPlayersForGroupAction(groupId);
        if (active && res.ok) {
          setSuggestedPlayers(res.data);
        }
      } catch {
        // Ignore network errors for optional suggestions
      } finally {
        if (active) setLoadingSuggested(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [isAddModalOpen, isHost, isOrganizer, groupId]);

  useEffect(() => {
    if (!isAddModalOpen || (!isHost && !isOrganizer)) return;
    let cancelled = false;
    listSharedGroupGuestsAction(groupId)
      .then((res) => {
        if (!cancelled && res.ok) {
          setSharedGroupGuests(res.data);
        }
      })
      .catch(() => {
        // Non-blocking suggestion load
      });
    return () => {
      cancelled = true;
    };
  }, [isAddModalOpen, isHost, isOrganizer, groupId]);

  const handleAddSharedGuest = async (guest: SharedGroupGuestSummary) => {
    setAddingGuestAccountId(guest.guestAccountId);
    setAddError(null);
    const res = await addGuestAccountToGroupAction({
      groupId,
      guestAccountId: guest.guestAccountId,
    });
    setAddingGuestAccountId(null);
    if (!res.ok) {
      setAddError(res.error);
      return;
    }
    setSharedGroupGuests((prev) => prev.filter((g) => g.guestAccountId !== guest.guestAccountId));
    showToast(`Added ${guest.name} to the roster.`);
    router.refresh();
  };

  const handleShareGuestProfile = (player: PlayerRecord) => {
    if (!player.guestShareToken) return;
    setSharingGuest(player);
  };

  // Guest mode state
  const [guestName, setGuestName] = useState("");
  const [guestGender, setGuestGender] = useState<"male" | "female">("male");
  const [guestRating, setGuestRating] = useState<number>(3.5);
  const [guestSaving, setGuestSaving] = useState(false);

  const [toast, setToast] = useState<string | null>(null);
  const toastTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [addError, setAddError] = useState<string | null>(null);
  const [rosterMessage, setRosterMessage] = useState<string | null>(null);

  const showToast = (msg: string) => {
    if (toastTimeoutRef.current !== null) clearTimeout(toastTimeoutRef.current);
    setRosterMessage(null);
    setToast(msg);
    toastTimeoutRef.current = setTimeout(() => {
      setToast(null);
      toastTimeoutRef.current = null;
    }, 3000);
  };

  const setRosterStatus = (msg: string | null) => {
    setRosterMessage(msg);
    if (msg) {
      setAddError(null);
      if (toastTimeoutRef.current !== null) {
        clearTimeout(toastTimeoutRef.current);
        toastTimeoutRef.current = null;
      }
      setToast(null);
    }
  };

  useEffect(() => {
    return () => {
      if (toastTimeoutRef.current !== null) clearTimeout(toastTimeoutRef.current);
    };
  }, []);

  // Live search for public users as user types
  useEffect(() => {
    const trimmed = username.replace(/^@/, "").trim();
    if (trimmed.length < 2) {
      return;
    }

    let cancelled = false;

    const timer = setTimeout(async () => {
      setIsSearching(true);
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
  }, [username, groupId]);

  const closeAllMenus = () => {
    document.querySelectorAll<HTMLDetailsElement>("details[data-player-menu][open]").forEach((el) => {
      el.removeAttribute("open");
    });
  };

  const handlePlayerMenuToggle = (event: React.SyntheticEvent<HTMLDetailsElement>) => {
    const details = event.currentTarget;
    if (details.open) {
      document.querySelectorAll<HTMLDetailsElement>("details[data-player-menu][open]").forEach((el) => {
        if (el !== details) {
          el.removeAttribute("open");
        }
      });
      const menuEl = details.querySelector<HTMLElement>("[data-player-menu-dropdown]");
      if (menuEl) {
        const rect = details.getBoundingClientRect();
        const menuHeight = menuEl.offsetHeight || 260;
        const spaceBelow = window.innerHeight - rect.bottom;
        if (spaceBelow < menuHeight + 16 && rect.top > menuHeight) {
          menuEl.classList.remove("top-full", "mt-1.5", "dropdown-animate");
          menuEl.classList.add("bottom-full", "mb-1.5", "dropdown-animate-up");
        } else {
          menuEl.classList.remove("bottom-full", "mb-1.5", "dropdown-animate-up");
          menuEl.classList.add("top-full", "mt-1.5", "dropdown-animate");
        }
      }
    }
  };

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent | TouchEvent) => {
      const openDetails = document.querySelectorAll<HTMLDetailsElement>("details[data-player-menu][open]");
      openDetails.forEach((el) => {
        if (!el.contains(event.target as Node)) {
          el.removeAttribute("open");
        }
      });
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        closeAllMenus();
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("touchstart", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("touchstart", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, []);

  const handleAddSearchedPlayer = async (accountId: string) => {
    setAddingAccountId(accountId);
    setAddError(null);
    try {
      const res = await addPlayerByAccountIdAction({ groupId, accountId });
      if (res.ok) {
        showToast(res.data?.name ? `Added ${res.data.name} to the roster.` : "Player added to the roster.");
        setUsername("");
        setSearchResults([]);
        setSuggestedPlayers((prev) => prev.filter((p) => p.accountId !== accountId));
        router.refresh();
      } else {
        if (res.error === "Not authorized" && (await checkSessionAndRedirectIfSignedOut())) return;
        setAddError(res.error ?? "Failed to add player.");
      }
    } catch {
      setAddError("Failed to add player.");
    } finally {
      setAddingAccountId(null);
    }
  };

  const handleAddGuest = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmed = guestName.trim();
    if (!trimmed || guestSaving) return;
    setGuestSaving(true);
    setAddError(null);
    const ratingToAdd = guestRating;
    try {
      const res = await createPlayerAction({
        groupId,
        name: trimmed,
        gender: guestGender,
        initialRating: ratingToAdd,
        idempotencyKey: createIdempotencyKey("guest_add"),
      });
      if (res.ok) {
        showToast(`Guest player "${trimmed}" added to the roster.`);
        setGuestName("");
        setGuestGender("male");
        setGuestRating(3.5);
        router.refresh();
      } else {
        if (res.error === "Not authorized" && (await checkSessionAndRedirectIfSignedOut())) return;
        setAddError(res.error ?? "Failed to add guest player.");
      }
    } catch {
      setAddError("Failed to add guest player.");
    } finally {
      setGuestSaving(false);
    }
  };

  const addPlayerByUsername = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const clean = username.replace(/^@/, "").trim();
    if (!clean) return;

    setLookupPending(true);
    setAddError(null);

    const matching = searchResults.find(
      (r) => r.username.toLowerCase() === clean.toLowerCase()
    );
    if (matching) {
      if (matching.alreadyInGroup) {
        setAddError("Player is already on the roster.");
        setLookupPending(false);
        return;
      }
      await handleAddSearchedPlayer(matching.accountId);
      setLookupPending(false);
      return;
    }

    const result = await addGroupPlayerByUsernameAction({ groupId, username: clean });
    if (result.ok) {
      showToast("Player added to the roster.");
      setUsername("");
      setSearchResults([]);
      router.refresh();
    } else {
      if (result.error === "Not authorized" && (await checkSessionAndRedirectIfSignedOut())) {
        setLookupPending(false);
        return;
      }
      setAddError(result.error ?? "Unable to find that player.");
    }
    setLookupPending(false);
  };

  const makeOrganizer = async (playerId: string) => {
    closeAllMenus();
    setPendingPlayerId(playerId);
    setRosterStatus(null);
    const result = await addGroupOrganizerAction({ groupId, playerId });
    if (!result.ok && result.error === "Not authorized" && (await checkSessionAndRedirectIfSignedOut())) {
      setPendingPlayerId(null);
      return;
    }
    setRosterStatus(result.ok ? "Player is now a group organizer." : result.error ?? "Unable to add organizer.");
    if (result.ok) router.refresh();
    setPendingPlayerId(null);
  };

  const removeOrganizer = async (playerId: string) => {
    closeAllMenus();
    setPendingPlayerId(playerId);
    setRosterStatus(null);
    const result = await removeGroupOrganizerAction({ groupId, playerId });
    if (!result.ok && result.error === "Not authorized" && (await checkSessionAndRedirectIfSignedOut())) {
      setPendingPlayerId(null);
      return;
    }
    setRosterStatus(result.ok ? "Player is no longer a group organizer." : result.error ?? "Unable to remove organizer.");
    if (result.ok) router.refresh();
    setPendingPlayerId(null);
  };

  const removePlayer = async (playerId: string) => {
    closeAllMenus();
    setPendingPlayerId(playerId);
    setRosterStatus(null);
    const result = await removeGroupPlayerAction({ groupId, playerId });
    if (!result.ok && result.error === "Not authorized" && (await checkSessionAndRedirectIfSignedOut())) {
      setPendingPlayerId(null);
      return;
    }
    setRosterStatus(result.ok ? "Player removed from the group." : result.error ?? "Unable to remove player.");
    if (result.ok) router.refresh();
    setPendingPlayerId(null);
  };

  const handleTransferHost = async (confirmationName: string) => {
    if (!transferTarget) return;
    if (confirmationName.trim() !== groupName.trim()) {
      setTransferError("Group name does not match.");
      return;
    }
    setTransferPending(true);
    setTransferError(null);
    try {
      const res = await transferGroupHostAction({
        groupId,
        playerId: transferTarget.id,
        confirmationName,
      });
      if (res.ok) {
        setRosterStatus(`Host privileges transferred to ${transferTarget.name}.`);
        setTransferTarget(null);
        router.refresh();
      } else {
        if (res.error === "Not authorized" && (await checkSessionAndRedirectIfSignedOut())) return;
        setTransferError(res.error ?? "Failed to transfer host privileges.");
      }
    } catch {
      setTransferError("Failed to transfer host privileges.");
    } finally {
      setTransferPending(false);
    }
  };

  return (
    <div className="space-y-4 min-w-0 w-full">
      {toast && (
        <Toast
          role="status"
          onDismiss={() => {
            if (toastTimeoutRef.current !== null) clearTimeout(toastTimeoutRef.current);
            setToast(null);
          }}
        >
          <span>{toast}</span>
        </Toast>
      )}

      {/* Add Player / Guest Bottom Sheet */}
      {(isHost || isOrganizer) && (
        <BottomSheet
          isOpen={isAddModalOpen}
          onClose={() => setIsAddModalOpen(false)}
          ariaLabel="Add player or guest"
          closeButtonAriaLabel="Close add player dialog"
          dataTestId="add-player-sheet"
        >
            <div className="pr-14">
              <h2 className="font-display text-xl sm:text-2xl font-black uppercase text-black leading-none">
                Add Player or Guest
              </h2>
              <p className="text-xs font-bold text-neutral-600 mt-1">
                Find registered accounts or add a quick guest.
              </p>
            </div>

            {/* Mode Switch Tabs */}
            <div className="grid grid-cols-2 gap-1 p-1 bg-white border-2 border-black rounded-xl">
              <button
                type="button"
                onClick={() => {
                  setAddMode("search");
                  setAddError(null);
                }}
                className={`inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs sm:text-sm font-black rounded-lg transition-[transform,background-color,box-shadow,border-color,color,opacity] cursor-pointer ${
                  addMode === "search"
                    ? "bg-black text-white"
                    : "text-neutral-700 hover:bg-neutral-100"
                }`}
              >
                <SearchIcon className="h-3.5 w-3.5 shrink-0" />
                <span>Find Player</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setAddMode("guest");
                  setAddError(null);
                }}
                className={`inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs sm:text-sm font-black rounded-lg transition-[transform,background-color,box-shadow,border-color,color,opacity] cursor-pointer ${
                  addMode === "guest"
                    ? "bg-black text-white"
                    : "text-neutral-700 hover:bg-neutral-100"
                }`}
              >
                <UserPlusIcon className="h-3.5 w-3.5 shrink-0" />
                <span>Add Guest</span>
              </button>
            </div>

            {addMode === "search" ? (
              <div className="space-y-3">
                <form onSubmit={addPlayerByUsername} className="relative">
                  <label htmlFor="roster-player-username" className="sr-only">Look up player by username</label>
                  <div className="relative">
                    <input
                      id="roster-player-username"
                      required
                      minLength={2}
                      maxLength={24}
                      value={username}
                      onChange={(event) => {
                        const val = event.target.value;
                        setUsername(val);
                        if (addError) setAddError(null);
                        if (val.replace(/^@/, "").trim().length < 2) {
                          setSearchResults([]);
                          setSearchHasRun(false);
                          setIsSearching(false);
                        }
                      }}
                      placeholder="Find player by username"
                      autoComplete="off"
                      disabled={lookupPending}
                      className="w-full rounded-xl border-2 border-black bg-white px-3.5 py-2.5 text-base font-bold shadow-[2px_2px_0px_0px_#000] focus:outline-none placeholder:text-neutral-500"
                    />
                    {isSearching && (
                      <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-bold text-neutral-600 motion-safe:animate-pulse">
                        Searching…
                      </span>
                    )}
                  </div>
                </form>

                {(() => {
                  const isSearchActive = username.replace(/^@/, "").trim().length >= 2 && searchHasRun;
                  const displayedAccounts = isSearchActive ? searchResults : suggestedPlayers;
                  const avatarPalette = [
                    "bg-[#bae6fd]",
                    "bg-[#fecdd3]",
                    "bg-[#fde047]",
                    "bg-[#e9d5ff]",
                    "bg-[#bbf7d0]",
                    "bg-[#fed7aa]",
                  ];

                  if (!isSearchActive && loadingSuggested && suggestedPlayers.length === 0) {
                    return (
                      <div className="rounded-2xl border-2 border-black bg-white p-4 text-center">
                        <p className="text-xs font-bold text-neutral-600">Loading players…</p>
                      </div>
                    );
                  }

                  if (isSearchActive && searchResults.length === 0) {
                    return (
                      <div className="rounded-2xl border-2 border-black bg-white p-4 text-center">
                        <p className="text-xs font-bold text-neutral-600">
                          No registered players found matching &ldquo;{username}&rdquo;.
                        </p>
                      </div>
                    );
                  }

                  if (!isSearchActive && suggestedPlayers.length === 0) {
                    return (
                      <div className="rounded-2xl border-2 border-black bg-white p-4 text-center">
                        <p className="text-xs font-bold text-neutral-600">
                          Type a name or @username to find players.
                        </p>
                      </div>
                    );
                  }

                  return (
                    <ul
                      data-testid="suggested-players-list"
                      className="rounded-2xl border-2 border-black bg-white divide-y divide-neutral-200 max-h-64 overflow-y-auto overflow-x-hidden"
                    >
                      {displayedAccounts.map((result, idx) => {
                        const primaryLabel = result.name.trim() || `@${result.username}`;
                        const initials = (result.name.trim() || result.username)
                          .split(" ")
                          .map((n) => n[0])
                          .filter(Boolean)
                          .slice(0, 2)
                          .join("")
                          .toUpperCase();
                        const avatarColor = avatarPalette[idx % avatarPalette.length];

                        return (
                          <li key={result.accountId} className="flex items-center justify-between gap-2.5 px-3.5 py-2.5">
                            <div className="flex items-center gap-2.5 min-w-0 flex-1">
                              <div className={`w-9 h-9 rounded-full border-2 border-black ${avatarColor} flex items-center justify-center font-black text-xs text-black shrink-0 select-none`}>
                                {initials || <UserRoundIcon className="w-4 h-4 text-black" />}
                              </div>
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
                                      <span>Best: @{result.bestPartner.username} ({result.bestPartner.synergyScore > 0 ? `+${result.bestPartner.synergyScore}%` : `${result.bestPartner.synergyScore}%`})</span>
                                    </span>
                                  )}
                                </div>
                              </div>
                            </div>
                            <button
                              type="button"
                              disabled={result.alreadyInGroup || addingAccountId === result.accountId}
                              onClick={() => handleAddSearchedPlayer(result.accountId)}
                              className={`shrink-0 rounded-xl border-2 border-black px-3 py-1.5 text-xs font-black shadow-[2px_2px_0px_0px_#000] active:translate-x-[1px] active:translate-y-[1px] disabled:cursor-not-allowed disabled:shadow-none disabled:bg-neutral-200 disabled:text-neutral-600 disabled:border-neutral-400 disabled:hover:bg-neutral-200 ${
                                result.alreadyInGroup
                                  ? "bg-neutral-200 text-neutral-600 cursor-default"
                                  : "bg-[#ccff00] text-black hover:bg-[#b8eb00] cursor-pointer"
                              }`}
                            >
                              {result.alreadyInGroup ? (
                                <span className="inline-flex items-center gap-1">
                                  <span>In Roster</span>
                                  <CheckIcon className="h-3 w-3 shrink-0" />
                                </span>
                              ) : addingAccountId === result.accountId ? (
                                "Adding…"
                              ) : (
                                "+ Add"
                              )}
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  );
                })()}
                {(() => {
                  const q = username.trim().toLowerCase();
                  const matchingGuests = q
                    ? sharedGroupGuests.filter(
                        (g) =>
                          g.name.toLowerCase().includes(q) ||
                          g.sourceGroupName.toLowerCase().includes(q),
                      )
                    : sharedGroupGuests;
                  if (matchingGuests.length === 0) return null;
                  return (
                    <div className="space-y-1.5 pt-2">
                      <p className="text-xs font-black text-neutral-700">
                        Guests from your other groups
                      </p>
                      <ul className="rounded-2xl border-2 border-black bg-white divide-y divide-neutral-200 max-h-48 overflow-y-auto overflow-x-hidden">
                        {matchingGuests.map((guest) => (
                          <li
                            key={guest.guestAccountId}
                            className="flex items-center justify-between gap-2.5 px-3.5 py-2.5"
                          >
                            <div className="min-w-0 flex-1">
                              <p className="truncate text-sm font-black text-black">{guest.name}</p>
                              <p className="truncate text-xs font-bold text-neutral-600">
                                {guest.sourceGroupName} · {formatDupr(guest.rating)}
                              </p>
                            </div>
                            <button
                              type="button"
                              disabled={addingGuestAccountId === guest.guestAccountId}
                              onClick={() => handleAddSharedGuest(guest)}
                              className="shrink-0 rounded-xl border-2 border-black bg-[#ccff00] px-3 py-1.5 text-xs font-black text-black shadow-[2px_2px_0px_0px_#000] hover:bg-[#b8eb00] active:translate-x-[1px] active:translate-y-[1px] disabled:opacity-60 cursor-pointer"
                            >
                              {addingGuestAccountId === guest.guestAccountId ? "Adding…" : "+ Add"}
                            </button>
                          </li>
                        ))}
                      </ul>
                    </div>
                  );
                })()}
              </div>
            ) : (
              <form onSubmit={handleAddGuest} className="space-y-3.5">
                <div className="space-y-1">
                  <label htmlFor="guest-player-name" className="block text-[11px] font-black uppercase tracking-wide text-neutral-700">
                    Guest Name *
                  </label>
                  <input
                    id="guest-player-name"
                    aria-label="Guest player name"
                    required
                    maxLength={60}
                    value={guestName}
                    onChange={(e) => setGuestName(e.target.value)}
                    placeholder="e.g., Sam (Wed night)"
                    className="w-full bg-white border-2 border-black rounded-xl px-3.5 py-2.5 text-black font-bold placeholder-neutral-400 text-base focus:outline-none focus:ring-2 focus:ring-black"
                  />
                </div>

                <div className="space-y-1">
                  <label htmlFor="guest-player-gender" className="block text-[11px] font-black uppercase tracking-wide text-neutral-700">
                    Gender
                  </label>
                  <CustomDropdown
                    id="guest-player-gender"
                    ariaLabel="Guest Gender"
                    value={guestGender}
                    onChange={(val) => setGuestGender(val as "male" | "female")}
                    options={[
                      { value: "male", label: "Male" },
                      { value: "female", label: "Female" },
                    ]}
                    sizeVariant="sm"
                    className="w-full"
                  />
                </div>

                <div className="bg-white border-2 border-black rounded-xl p-3.5">
                  <RatingSlider
                    id="guest-player-rating"
                    label="Guest Rating"
                    value={guestRating}
                    onChange={setGuestRating}
                    dataTestId="guest-player-rating"
                    showDescription={true}
                  />
                </div>

                <button
                  type="submit"
                  disabled={guestSaving || !guestName.trim()}
                  className="w-full py-3 px-4 rounded-xl border-2 border-black bg-[#ccff00] text-black hover:bg-[#b8eb00] text-sm sm:text-base font-black shadow-[3px_3px_0px_0px_#000] active:translate-x-[1px] active:translate-y-[1px] disabled:cursor-not-allowed disabled:shadow-none disabled:bg-neutral-200 disabled:text-neutral-600 disabled:border-neutral-400 disabled:hover:bg-neutral-200 cursor-pointer transition-colors"
                >
                  {guestSaving ? "Adding..." : "Add Guest to Roster"}
                </button>
              </form>
            )}

            {addError && (
              <p role="alert" className="text-xs font-bold text-red-600">
                {addError}
              </p>
            )}
        </BottomSheet>
      )}

      {/* Import Players Bottom Sheet */}
      {(isHost || isOrganizer) && (
        <BottomSheet
          isOpen={isImportModalOpen}
          onClose={() => setIsImportModalOpen(false)}
          ariaLabel="Import players"
          closeButtonAriaLabel="Close import players dialog"
          dataTestId="import-players-sheet"
        >
          <div className="pr-14">
            <h2 className="font-display text-xl sm:text-2xl font-black uppercase text-black leading-none">
              Import Players
            </h2>
            <p className="text-xs font-bold text-neutral-600 mt-1">
              Paste a list, copy from another group, or upload a CSV.
            </p>
          </div>
          <ImportPlayersPanel
            groupId={groupId}
            existingPlayers={players}
            onImported={(_added, summaryMessage) => {
              setIsImportModalOpen(false);
              showToast(summaryMessage);
              router.refresh();
            }}
          />
        </BottomSheet>
      )}

      {/* Roster Directory Section */}
      <section
        aria-label="Group roster"
        className="space-y-3 rounded-2xl border-2 border-black bg-[#fef08a] p-4 min-w-0"
      >
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-display text-xl font-black uppercase text-black">Roster ({players.length})</h2>
          {(isHost || isOrganizer) && (
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setIsImportModalOpen(true)}
                data-testid="open-import-players-modal-button"
                data-hydrated={mounted ? "true" : undefined}
                aria-label="Import players"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border-2 border-black bg-white hover:bg-neutral-50 text-black text-xs sm:text-sm font-black shadow-[2px_2px_0px_0px_#000] active:translate-x-0.5 active:translate-y-0.5 transition-[transform,background-color,box-shadow,border-color,color,opacity] cursor-pointer"
              >
                <ImportIcon className="w-3.5 h-3.5" />
                <span>Import</span>
              </button>
              <button
                type="button"
                onClick={() => setIsAddModalOpen(true)}
                data-testid="open-add-player-modal-button"
                data-hydrated={mounted ? "true" : undefined}
                aria-label="Add player or guest"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border-2 border-black bg-white hover:bg-neutral-50 text-black text-xs sm:text-sm font-black shadow-[2px_2px_0px_0px_#000] active:translate-x-0.5 active:translate-y-0.5 transition-[transform,background-color,box-shadow,border-color,color,opacity] cursor-pointer"
              >
                <UserPlusIcon className="w-3.5 h-3.5" />
                <span>Add</span>
              </button>
            </div>
          )}
        </div>

        <div className="space-y-3">

        {players.length > 0 && (
          <div className="space-y-2 pt-1">
          <div className="flex flex-col lg:flex-row lg:items-center gap-2">
          {/* Search bar */}
          <div className="relative flex-1 min-w-0">
            <input
              type="text"
              id="roster-search-input"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search name or @username"
              aria-label="Search roster"
              data-testid="roster-search-input"
              className="w-full rounded-lg border-2 border-black bg-white px-3 py-1.5 text-base font-bold shadow-[2px_2px_0px_0px_#000] focus:outline-none placeholder:text-neutral-500"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                aria-label="Clear search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-neutral-600 hover:text-black font-black text-sm cursor-pointer"
              >
                ×
              </button>
            )}
          </div>

          {/* Filter & Sort controls row */}
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <div className="flex items-center gap-1.5">
              <label htmlFor="roster-filter" className="sr-only sm:not-sr-only text-xs font-bold text-neutral-800 shrink-0">
                Filter:
              </label>
              <CustomDropdown
                id="roster-filter"
                ariaLabel="Filter roster"
                dataTestId="roster-filter-select"
                value={filterType}
                onChange={(val) => setFilterType(val as RosterFilterType)}
                options={[
                  { value: "all", label: `All (${players.length})` },
                  { value: "pinned", label: `Pinned (${pinnedCount})` },
                  { value: "organizers", label: `Organizers (${organizerCount})` },
                  { value: "members", label: `Members (${memberCount})` },
                  { value: "guests", label: `Guests (${guestCount})` },
                ]}
                sizeVariant="xs"
              />
            </div>

            {hasGenderData && (
              <div className="flex items-center gap-1.5">
                <label htmlFor="roster-gender-filter" className="sr-only sm:not-sr-only text-xs font-bold text-neutral-800 shrink-0">
                  Gender:
                </label>
                <CustomDropdown
                  id="roster-gender-filter"
                  ariaLabel="Filter by gender"
                  dataTestId="roster-gender-filter-select"
                  value={filterGender}
                  onChange={(val) => setFilterGender(val as RosterFilterGender)}
                  options={[
                    { value: "all", label: "All Genders" },
                    { value: "male", label: "Male" },
                    { value: "female", label: "Female" },
                  ]}
                  sizeVariant="xs"
                />
              </div>
            )}

            <div className="flex items-center gap-1.5">
              <label htmlFor="roster-sort" className="sr-only sm:not-sr-only text-xs font-bold text-neutral-800 shrink-0">
                Sort:
              </label>
              <CustomDropdown
                id="roster-sort"
                ariaLabel="Sort roster"
                dataTestId="roster-sort-select"
                value={sortOption}
                onChange={(val) => setSortOption(val as RosterSortOption)}
                options={[
                  { value: "name_asc", label: "Name (A–Z)" },
                  { value: "name_desc", label: "Name (Z–A)" },
                  { value: "rating_desc", label: "Rating (High–Low)" },
                  { value: "rating_asc", label: "Rating (Low–High)" },
                  { value: "games_desc", label: "Most Games" },
                  { value: "games_asc", label: "Least Games" },
                ]}
                sizeVariant="xs"
                align="right"
              />
            </div>
          </div>
          </div>

          {(searchQuery || filterType !== "all" || filterGender !== "all") && (
            <div className="flex items-center justify-between text-xs font-bold text-neutral-700 px-1 pt-0.5">
              <span>
                Showing {filteredAndSortedPlayers.length} of {players.length} players
              </span>
              <button
                type="button"
                onClick={() => {
                  setSearchQuery("");
                  setFilterType("all");
                  setFilterGender("all");
                }}
                className="font-bold text-neutral-900 underline hover:text-black cursor-pointer"
              >
                Reset
              </button>
            </div>
          )}
        </div>
      )}

      {players.length === 0 ? (
        <p className="rounded-lg border border-black bg-[#FFFDF7] px-3 py-3 text-sm font-bold text-neutral-700">No players on the roster yet.</p>
      ) : filteredAndSortedPlayers.length === 0 ? (
        <div className="rounded-xl border-2 border-black bg-[#FFFDF7] p-4 text-center space-y-2">
          <p className="text-xs font-bold text-neutral-600">
            No players found matching your search or filters.
          </p>
          <button
            type="button"
            onClick={() => {
              setSearchQuery("");
              setFilterType("all");
              setFilterGender("all");
            }}
            className="text-sm font-bold underline hover:text-black cursor-pointer"
          >
            Reset Filters
          </button>
        </div>
      ) : (
        <>
        <div
          className="flex items-center gap-3.5 px-1 text-xs font-bold text-neutral-800"
          data-testid="roster-role-legend"
        >
          <span className="inline-flex items-center gap-1.5">
            <span
              aria-hidden="true"
              className="w-[15px] h-[15px] rounded-full border-[1.5px] border-black bg-[#FACC15] flex items-center justify-center shrink-0"
            >
              <CrownIcon className="w-2.5 h-2.5 text-black" />
            </span>
            <span>Host</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span
              aria-hidden="true"
              className="w-[15px] h-[15px] rounded-full border-[1.5px] border-black bg-[#3B82F6] flex items-center justify-center shrink-0"
            >
              <StarIcon className="w-2.5 h-2.5 text-white" filled />
            </span>
            <span>Organizer</span>
          </span>
        </div>
        <ul className="divide-y-2 divide-neutral-200 rounded-xl bg-[#FFFDF7]" data-testid="roster-players-list" aria-label="Roster players">
          {(isRosterExpanded || searchQuery || filterType !== "all" || filterGender !== "all"
            ? filteredAndSortedPlayers
            : filteredAndSortedPlayers.slice(0, 5)
          ).map((player) => {
            const organizer = player.accountId ? organizers.find(({ accountId }) => accountId === player.accountId) : undefined;
            const playerUsername = player.username || organizer?.username;
            const isPinned = pinnedPlayerIds.has(player.id);
            const displayName = player.name.trim();
            const hasDisplayName = Boolean(displayName);
            const showRating = canViewPlayerDetails(player);
            const avatarColor = getAvatarBgClass(player.name, player.avatarColor);
            const rowBgClass = organizer
              ? organizer.isHost
                ? "bg-[#fef9c3] [@media(hover:hover)]:hover:bg-[#fef08a]/80 active:bg-[#fef08a]/80"
                : "bg-[#e0f2fe] [@media(hover:hover)]:hover:bg-[#bae6fd]/70 active:bg-[#bae6fd]/70"
              : "[@media(hover:hover)]:hover:bg-neutral-100/60 active:bg-neutral-100/80";
            return (
              <li
                key={player.id}
                onClick={() => playerPreview?.openPlayerPreview(player)}
                data-role={organizer ? (organizer.isHost ? "host" : "organizer") : undefined}
                className={`flex items-center justify-between gap-3 px-3.5 py-3 first:rounded-t-xl last:rounded-b-xl cursor-pointer touch-manipulation transition-colors ${rowBgClass}`}
                data-testid={`roster-player-row-${player.name}`}
              >
                <div className="flex items-center gap-3 min-w-0 flex-1">
                  <div className={`relative w-9 h-9 rounded-full border-2 border-black ${avatarColor} flex items-center justify-center font-black text-xs text-black shrink-0 select-none`}>
                    <AvatarContent
                      name={displayName}
                      avatarIcon={player.avatarIcon}
                      iconClassName="w-4 h-4 text-black"
                    />
                    {isPinned && (
                      <span
                        role="img"
                        title="Pinned"
                        aria-label="Pinned"
                        data-testid={`pinned-badge-${player.name}`}
                        className="absolute -top-[3px] -right-[3px] w-[15px] h-[15px] rounded-full border-[1.5px] border-black bg-[#C6F600] flex items-center justify-center"
                      >
                        <PinIcon className="w-2.5 h-2.5 text-black" filled />
                      </span>
                    )}
                    {organizer && (
                      <span
                        role="img"
                        title={organizer.isHost ? "Host" : "Organizer"}
                        aria-label={organizer.isHost ? "Host" : "Organizer"}
                        data-testid={`role-badge-${player.name}`}
                        className={`absolute -bottom-[3px] -right-[3px] w-[15px] h-[15px] rounded-full border-[1.5px] border-black flex items-center justify-center ${
                          organizer.isHost ? "bg-[#FACC15]" : "bg-[#3B82F6]"
                        }`}
                      >
                        {organizer.isHost ? (
                          <CrownIcon className="w-2.5 h-2.5 text-black" />
                        ) : (
                          <StarIcon className="w-2.5 h-2.5 text-white" filled />
                        )}
                      </span>
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    {/* Line 1: Primary Name (or @username in bold if no display name) */}
                    <div className="truncate text-base font-black text-black">
                      {hasDisplayName ? (
                        displayName
                      ) : playerUsername ? (
                        <Link
                          href={`/players/${encodeURIComponent(playerUsername)}`}
                          onClick={(e) => e.stopPropagation()}
                          className="hover:underline cursor-pointer"
                        >
                          @{playerUsername}
                        </Link>
                      ) : null}
                    </div>

                    {/* Line 2: @username · rating (or just rating, or just @username if rating is hidden) */}
                    {((hasDisplayName && playerUsername) || showRating) && (
                      <div className="truncate text-xs font-bold text-neutral-600 mt-0.5">
                        {hasDisplayName && playerUsername ? (
                          <>
                            <Link
                              href={`/players/${encodeURIComponent(playerUsername)}`}
                              onClick={(e) => e.stopPropagation()}
                              className="hover:text-black hover:underline cursor-pointer"
                            >
                              @{playerUsername}
                            </Link>
                            {showRating && ` · ${formatDupr(player.rating)}`}
                          </>
                        ) : (
                          showRating && formatDupr(player.rating)
                        )}
                      </div>
                    )}
                  </div>
                </div>
                <div className="shrink-0 flex items-center justify-end">
                  {(isHost || isOrganizer) ? (
                    <>
                      <details
                        className="relative open:z-40"
                        data-player-menu
                        onToggle={handlePlayerMenuToggle}
                        onClick={(e) => e.stopPropagation()}
                      >
                        <summary
                          aria-label={`Options for ${player.name}`}
                          className="w-8 h-8 flex items-center justify-center rounded-lg border-2 border-black bg-[#FFFDF7] text-black text-sm font-black leading-none shadow-[1.5px_1.5px_0px_0px_#171717] hover:bg-[#ccff00] active:translate-x-0.5 active:translate-y-0.5 active:shadow-none transition-[transform,background-color,box-shadow,border-color,color,opacity] cursor-pointer list-none select-none shrink-0"
                        >
                          ···
                        </summary>
                        <div
                          data-player-menu-dropdown
                          role="menu"
                          aria-label={`Options for ${player.name}`}
                          className="absolute right-0 top-full mt-1.5 z-40 w-[260px] max-w-[calc(100vw-32px)] rounded-[20px] border-[2.5px] border-black bg-white p-2 dropdown-animate space-y-0.5"
                        >
                          {/* Section 1: Player Actions */}
                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => {
                              closeAllMenus();
                              togglePinnedPlayer(groupId, player.id);
                            }}
                            className="flex w-full min-h-[48px] items-center gap-3 rounded-xl px-3 py-2 text-left text-[15px] font-semibold text-black hover:bg-[#F0EEE7] active:bg-[#EAE5D9] transition-colors duration-150 cursor-pointer select-none"
                          >
                            {isPinned ? (
                              <PinOffIcon className="w-[18px] h-[18px] shrink-0 text-black stroke-2" />
                            ) : (
                              <PinIcon className="w-[18px] h-[18px] shrink-0 text-black stroke-2" filled={false} />
                            )}
                            <span>{isPinned ? "Unpin player" : "Pin player"}</span>
                          </button>

                          {playerUsername && (
                            <Link
                              href={`/players/${encodeURIComponent(playerUsername)}`}
                              role="menuitem"
                              onClick={closeAllMenus}
                              className="flex w-full min-h-[48px] items-center gap-3 rounded-xl px-3 py-2 text-left text-[15px] font-semibold text-black hover:bg-[#F0EEE7] active:bg-[#EAE5D9] transition-colors duration-150 cursor-pointer select-none"
                            >
                              <UserRoundIcon className="w-[18px] h-[18px] shrink-0 text-black stroke-2" />
                              <span>View profile</span>
                            </Link>
                          )}

                          {!player.accountId && (
                            <>
                              {player.guestShareToken && (
                                <>
                                  <Link
                                    href={`/guests/${encodeURIComponent(player.guestShareToken)}?fromGroup=${encodeURIComponent(groupId)}`}
                                    role="menuitem"
                                    onClick={closeAllMenus}
                                    className="flex w-full min-h-[48px] items-center gap-3 rounded-xl px-3 py-2 text-left text-[15px] font-semibold text-black hover:bg-[#F0EEE7] active:bg-[#EAE5D9] transition-colors duration-150 cursor-pointer select-none"
                                  >
                                    <UserRoundIcon className="w-[18px] h-[18px] shrink-0 text-black stroke-2" />
                                    <span>View profile</span>
                                  </Link>
                                  <button
                                    type="button"
                                    role="menuitem"
                                    onClick={() => {
                                      closeAllMenus();
                                      void handleShareGuestProfile(player);
                                    }}
                                    className="flex w-full min-h-[48px] items-center gap-3 rounded-xl px-3 py-2 text-left text-[15px] font-semibold text-black hover:bg-[#F0EEE7] active:bg-[#EAE5D9] transition-colors duration-150 cursor-pointer select-none"
                                  >
                                    <ShareIcon className="w-[18px] h-[18px] shrink-0 text-black stroke-2" />
                                    <span>Share profile</span>
                                  </button>
                                  <div className="my-1 border-t border-neutral-300" role="separator" />
                                </>
                              )}
                              <button
                                type="button"
                                role="menuitem"
                                onClick={() => {
                                  closeAllMenus();
                                  setEditingGuest(player);
                                }}
                                className="flex w-full min-h-[48px] items-center gap-3 rounded-xl px-3 py-2 text-left text-[15px] font-semibold text-black hover:bg-[#F0EEE7] active:bg-[#EAE5D9] transition-colors duration-150 cursor-pointer select-none"
                              >
                                <PencilIcon className="w-[18px] h-[18px] shrink-0 text-black stroke-2" />
                                <span>Edit guest</span>
                              </button>
                              <button
                                type="button"
                                role="menuitem"
                                onClick={() => {
                                  closeAllMenus();
                                  setLinkingPlayer(player);
                                }}
                                className="flex w-full min-h-[48px] items-center gap-3 rounded-xl px-3 py-2 text-left text-[15px] font-semibold text-black hover:bg-[#F0EEE7] active:bg-[#EAE5D9] transition-colors duration-150 cursor-pointer select-none"
                              >
                                <LinkIcon className="w-[18px] h-[18px] shrink-0 text-black stroke-2" />
                                <span>Link/merge account</span>
                              </button>
                            </>
                          )}

                          {/* Section 2: Group Management */}
                          {!organizer?.isHost && isHost && (organizer || player.accountId) && (
                            <>
                              <div className="my-1 border-t border-neutral-300" role="separator" />
                              {organizer ? (
                                <>
                                  <button
                                    type="button"
                                    role="menuitem"
                                    disabled={pendingPlayerId === player.id}
                                    onClick={() => void removeOrganizer(player.id)}
                                    className="flex w-full min-h-[48px] items-center gap-3 rounded-xl px-3 py-2 text-left text-[15px] font-semibold text-black hover:bg-[#F0EEE7] active:bg-[#EAE5D9] transition-colors duration-150 cursor-pointer select-none disabled:cursor-not-allowed disabled:opacity-50"
                                  >
                                    <ShieldMinusIcon className="w-[18px] h-[18px] shrink-0 text-black stroke-2" />
                                    <span>{pendingPlayerId === player.id ? "Removing…" : "Remove organizer"}</span>
                                  </button>
                                  <button
                                    type="button"
                                    role="menuitem"
                                    disabled={pendingPlayerId === player.id}
                                    onClick={() => {
                                      closeAllMenus();
                                      setTransferError(null);
                                      setTransferTarget(player);
                                    }}
                                    className="flex w-full min-h-[48px] items-center gap-3 rounded-xl px-3 py-2 text-left text-[15px] font-semibold text-black hover:bg-[#F0EEE7] active:bg-[#EAE5D9] transition-colors duration-150 cursor-pointer select-none disabled:cursor-not-allowed disabled:opacity-50"
                                  >
                                    <CrownIcon className="w-[18px] h-[18px] shrink-0 text-black stroke-2" />
                                    <span>Transfer host</span>
                                  </button>
                                </>
                              ) : player.accountId ? (
                                <button
                                  type="button"
                                  role="menuitem"
                                  disabled={pendingPlayerId === player.id}
                                  onClick={() => void makeOrganizer(player.id)}
                                  className="flex w-full min-h-[48px] items-center gap-3 rounded-xl px-3 py-2 text-left text-[15px] font-semibold text-black hover:bg-[#F0EEE7] active:bg-[#EAE5D9] transition-colors duration-150 cursor-pointer select-none disabled:cursor-not-allowed disabled:opacity-50"
                                >
                                  <ShieldPlusIcon className="w-[18px] h-[18px] shrink-0 text-black stroke-2" />
                                  <span>{pendingPlayerId === player.id ? "Adding…" : "Make a group organizer"}</span>
                                </button>
                              ) : null}
                            </>
                          )}

                          {/* Section 3: Destructive Actions */}
                          {!organizer?.isHost && (!organizer || isHost) && (
                            <>
                              <div className="my-1 border-t border-neutral-300" role="separator" />
                              <button
                                type="button"
                                role="menuitem"
                                disabled={pendingPlayerId === player.id}
                                onClick={() => {
                                  closeAllMenus();
                                  setGuestToRemove(player);
                                }}
                                className="flex w-full min-h-[48px] items-center gap-3 rounded-xl px-3 py-2 text-left text-[15px] font-semibold text-[#E32929] hover:bg-[#F0EEE7] active:bg-[#EAE5D9] transition-colors duration-150 cursor-pointer select-none disabled:cursor-not-allowed disabled:opacity-50"
                              >
                                <Trash2Icon className="w-[18px] h-[18px] shrink-0 text-[#E32929] stroke-2" />
                                <span>{pendingPlayerId === player.id ? "Removing…" : "Remove player"}</span>
                              </button>
                            </>
                          )}
                        </div>
                      </details>
                  </>
                ) : (
                    playerUsername && (
                      <Link
                        href={`/players/${encodeURIComponent(playerUsername)}`}
                        onClick={(e) => e.stopPropagation()}
                        aria-label="View profile"
                        title="View profile"
                        className="p-1.5 text-black hover:translate-x-0.5 transition-transform cursor-pointer shrink-0"
                      >
                        <span className="sr-only">View profile</span>
                        <ChevronRightIcon className="w-5 h-5 stroke-[2.5]" />
                      </Link>
                    )
                  )}
                </div>
              </li>
            );
          })}
        </ul>
        {!searchQuery && filterType === "all" && filterGender === "all" && filteredAndSortedPlayers.length > 5 && (
          <button
            type="button"
            onClick={() => setIsRosterExpanded((prev) => !prev)}
            data-testid="toggle-roster-expand-button"
            className="w-full flex items-center justify-center gap-1.5 py-2.5 px-4 rounded-xl border-2 border-black bg-white hover:bg-neutral-50 text-xs sm:text-sm font-black text-black shadow-[2px_2px_0px_0px_#000] active:translate-x-0.5 active:translate-y-0.5 transition-[transform,background-color,box-shadow,border-color,color,opacity] cursor-pointer"
          >
            <span>
              {isRosterExpanded
                ? "Show fewer"
                : `View all ${filteredAndSortedPlayers.length} players`}
            </span>
            <ChevronDownIcon
              className={`w-4 h-4 text-black transition-transform duration-200 ${
                isRosterExpanded ? "rotate-180" : "rotate-0"
              }`}
            />
          </button>
        )}
        </>
      )}
      {rosterMessage && <p role="status" data-testid="roster-status-message" className="text-xs font-bold">{rosterMessage}</p>}
        </div>
      {linkingPlayer && (
        <LinkGuestModal
          key={linkingPlayer.id}
          isOpen={true}
          onClose={() => setLinkingPlayer(null)}
          guestPlayer={linkingPlayer}
          groupId={groupId}
          allPlayers={players}
          onLinked={(linkedAccountName) => {
            setRosterStatus(`Successfully linked ${linkingPlayer.name} to ${linkedAccountName}.`);
            setLinkingPlayer(null);
            router.refresh();
          }}
        />
      )}
      {editingGuest && (
        <EditGuestModal
          key={editingGuest.id}
          isOpen={true}
          onClose={() => setEditingGuest(null)}
          guestPlayer={editingGuest}
          groupId={groupId}
          onGuestUpdated={(updatedName, updatedGender) => {
            setRosterStatus(`Guest "${updatedName}" updated${updatedGender ? ` (${updatedGender})` : ""}.`);
            setEditingGuest(null);
            router.refresh();
          }}
        />
      )}
      {sharingGuest && sharingGuest.guestShareToken && (
        <ShareGuestModal
          isOpen={true}
          onClose={() => setSharingGuest(null)}
          guestName={sharingGuest.name}
          shareToken={sharingGuest.guestShareToken}
        />
      )}
      <ConfirmGroupNameModal
        isOpen={Boolean(transferTarget)}
        onClose={() => {
          setTransferTarget(null);
          setTransferError(null);
        }}
        onConfirm={handleTransferHost}
        title="Transfer Host"
        description="You are about to transfer host privileges. Are you sure? Enter in the name of the group to continue."
        groupName={groupName}
        confirmButtonText="Transfer Host"
        pendingButtonText="Transferring…"
        confirmVariant="danger"
        error={transferError}
        isPending={transferPending}
        onClearError={() => setTransferError(null)}
      />
      <ConfirmDialog
        isOpen={Boolean(guestToRemove)}
        onClose={() => setGuestToRemove(null)}
        onConfirm={async () => {
          if (guestToRemove) {
            const id = guestToRemove.id;
            setGuestToRemove(null);
            await removePlayer(id);
          }
        }}
        title={guestToRemove && guestToRemove.accountId ? "Remove Member" : "Remove Guest"}
        description={
          guestToRemove
            ? guestToRemove.accountId
              ? `Remove ${guestToRemove.name} from ${groupName}? They will lose access to this group until re-invited or re-joining. Past match history is preserved.`
              : getRemoveGuestConfirmationMessage(guestToRemove.name, guestToRemove.ratedGamesPlayed ?? 0)
            : ""
        }
        confirmText="Remove"
        cancelText="Cancel"
        confirmVariant="danger"
        disabled={pendingPlayerId !== null}
        confirmDataTestId="confirm-remove-guest-button"
      />
    </section>
    </div>
  );
}
