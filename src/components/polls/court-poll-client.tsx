"use client";

import React, { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import type {
  CourtPollVoter,
  NotificationDispatchSummary,
  SavedGroupCourt,
  SerializedCourtPollDetails,
} from "@/lib/polls/types";
import { BellIcon, CalendarIcon, CheckIcon, MapPinIcon, ShareIcon, Trash2Icon, XIcon } from "@/components/ui/icons";
import { BottomSheet } from "@/components/ui/bottom-sheet";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import {
  buildExternalMapUrl,
  formatDistanceMiles,
  haversineDistanceMiles,
  isApplePlatform,
} from "@/lib/polls/location";
import {
  CourtLocationAutocomplete,
  type CourtLocationValue,
} from "./court-location-autocomplete";
import { PollTimeDate } from "./poll-time-date";
import { PushAlertsControl } from "./push-alerts-control";
import { usePollWeather, type WeatherQueryItem } from "./use-poll-weather";
import { useViewerLocation } from "./use-viewer-location";
import { VoterAvatarStack, VoterListSheet } from "./voter-avatar-stack";
import { WeatherPill } from "./weather-pill";

const emptySubscribe = () => () => {};

function getBrowserTimeZone(): string | undefined {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || undefined;
  } catch {
    return undefined;
  }
}

function toLocalDateTimeInput(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function toLocalDateKey(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function toLocalTimeValue(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function buildRelativeDayOptions(anchorDateIso: string): { value: string; label: string }[] {
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const options: { value: string; label: string }[] = [];
  const seen = new Set<string>();

  const formatLabel = (d: Date, diffDays: number) => {
    if (diffDays === 0) return "Today";
    if (diffDays === 1) return "Tomorrow";
    return new Intl.DateTimeFormat("en-US", {
      weekday: "short",
      month: "short",
      day: "numeric",
    }).format(d);
  };

  for (let i = 0; i <= 14; i += 1) {
    const d = new Date(today);
    d.setDate(today.getDate() + i);
    const value = toLocalDateKey(d);
    seen.add(value);
    options.push({ value, label: formatLabel(d, i) });
  }

  const anchor = new Date(anchorDateIso);
  if (!Number.isNaN(anchor.getTime())) {
    const anchorMidnight = new Date(anchor.getFullYear(), anchor.getMonth(), anchor.getDate());
    const anchorKey = toLocalDateKey(anchorMidnight);
    if (!seen.has(anchorKey)) {
      const diffDays = Math.round((anchorMidnight.getTime() - today.getTime()) / 86_400_000);
      options.push({ value: anchorKey, label: formatLabel(anchorMidnight, diffDays) });
      options.sort((a, b) => a.value.localeCompare(b.value));
    }
  }

  return options;
}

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
  const router = useRouter();
  const mounted = useSyncExternalStore(emptySubscribe, () => true, () => false);
  const viewerCoords = useViewerLocation();
  const preferAppleMaps = mounted ? isApplePlatform() : false;
  const [data, setData] = useState<SerializedCourtPollDetails>(initialPoll);
  const [selectedOptionIds, setSelectedOptionIds] = useState<string[]>(
    () => (initialPoll.myResponse && !initialPoll.myResponse.cantMakeIt ? [...initialPoll.myResponse.selectedOptionIds] : []),
  );
  const [cantMakeIt, setCantMakeIt] = useState<boolean>(
    () => Boolean(initialPoll.myResponse?.cantMakeIt),
  );
  const [confirmOptionId, setConfirmOptionId] = useState<string>(
    () => initialPoll.poll.confirmedOptionId ?? initialPoll.options[0]?.id ?? "",
  );
  const [voterSheetTarget, setVoterSheetTarget] = useState<
    { kind: "option"; optionId: string } | { kind: "cantMakeIt" } | null
  >(null);
  const [confirmPlayAt, setConfirmPlayAt] = useState<string>(() =>
    toLocalDateTimeInput(initialPoll.poll.playAt),
  );
  const [showConfirmSheet, setShowConfirmSheet] = useState(false);
  const [editingConfirmTime, setEditingConfirmTime] = useState(false);
  const [showSuggestForm, setShowSuggestForm] = useState(false);
  const [suggestLocation, setSuggestLocation] = useState<CourtLocationValue>({
    courtName: "",
    address: null,
    latitude: null,
    longitude: null,
  });
  const [suggestPlayAt, setSuggestPlayAt] = useState(() =>
    toLocalDateTimeInput(initialPoll.poll.playAt),
  );
  const [showSuggestTimeForm, setShowSuggestTimeForm] = useState(false);
  const [showManageNotificationsSheet, setShowManageNotificationsSheet] = useState(false);
  const [suggestTimeClock, setSuggestTimeClock] = useState(() => {
    const d = new Date(initialPoll.poll.playAt);
    return Number.isNaN(d.getTime()) ? "19:00" : toLocalTimeValue(new Date(d.getTime() + 60 * 60 * 1000));
  });
  const [suggestTimeDate, setSuggestTimeDate] = useState(() => {
    const d = new Date(initialPoll.poll.playAt);
    return Number.isNaN(d.getTime()) ? toLocalDateKey(new Date()) : toLocalDateKey(d);
  });
  const [busyAction, setBusyAction] = useState<
    "vote" | "publish" | "confirm" | "delete" | "suggest" | "suggestTime" | "voteTime" | "deleteTime" | null
  >(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [shareFeedback, setShareFeedback] = useState<string | null>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const handleClickOutside = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setMenuOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [menuOpen]);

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
    if (showSuggestForm && suggestLocation.latitude !== null && suggestLocation.longitude !== null) {
      const rawPlayAt = isOpenSignup && suggestPlayAt ? new Date(suggestPlayAt) : new Date(data.poll.playAt);
      if (!Number.isNaN(rawPlayAt.getTime())) {
        items.push({
          key: "__suggest__",
          latitude: suggestLocation.latitude,
          longitude: suggestLocation.longitude,
          playAt: rawPlayAt.toISOString(),
        });
      }
    }
    return items;
  }, [data.options, data.poll.playAt, isOpenSignup, showSuggestForm, suggestLocation.latitude, suggestLocation.longitude, suggestPlayAt]);

  const weatherForecasts = usePollWeather(weatherQueries);

  const confirmedOption = useMemo(
    () => data.options.find((opt) => opt.id === data.poll.confirmedOptionId) ?? null,
    [data.options, data.poll.confirmedOptionId],
  );

  const maxVotes = useMemo(
    () => data.options.reduce((max, opt) => Math.max(max, opt.voteCount), 0),
    [data.options],
  );

  const leadingOption = useMemo(
    () => (maxVotes > 0 ? data.options.find((opt) => opt.voteCount === maxVotes) ?? null : null),
    [data.options, maxVotes],
  );

  const selectedConfirmOption = useMemo(
    () => data.options.find((opt) => opt.id === confirmOptionId) ?? null,
    [data.options, confirmOptionId],
  );

  const hasUnsavedVoteChanges = useMemo(() => {
    if (!data.myResponse) return true;
    if (cantMakeIt !== data.myResponse.cantMakeIt) return true;
    if (cantMakeIt) return false;
    const savedSet = new Set(data.myResponse.selectedOptionIds);
    if (savedSet.size !== selectedOptionIds.length) return true;
    return selectedOptionIds.some((id) => !savedSet.has(id));
  }, [data.myResponse, cantMakeIt, selectedOptionIds]);

  function handleOpenConfirmSheet() {
    setError(null);
    setConfirmOptionId(leadingOption?.id ?? data.options[0]?.id ?? "");
    setConfirmPlayAt(toLocalDateTimeInput(data.poll.playAt));
    setEditingConfirmTime(false);
    setShowConfirmSheet(true);
  }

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

  function formatNotificationSummary(summary: NotificationDispatchSummary | null): string {
    if (!summary) return "";
    if (!summary.pushConfigured) {
      return " Push alerts are not configured on this server yet, so share the poll link in your group chat.";
    }
    if (summary.targetedSubscriptions === 0) {
      return " No opted-in devices yet — use Share to post it in your group chat.";
    }
    const parts: string[] = [];
    if (summary.sentCount > 0) parts.push(`${summary.sentCount} alert${summary.sentCount === 1 ? "" : "s"} sent`);
    if (summary.alreadySentCount > 0) parts.push(`${summary.alreadySentCount} already delivered`);
    if (summary.failedCount > 0) parts.push(`${summary.failedCount} failed`);
    if (summary.expiredPrunedCount > 0) parts.push(`${summary.expiredPrunedCount} expired removed`);
    return parts.length > 0 ? ` (${parts.join(", ")}).` : ".";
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

  async function handleConfirmAndNotify() {
    setError(null);
    setFeedback(null);
    if (!confirmOptionId) {
      setError("Pick a court before confirming.");
      return;
    }
    const parsedPlayAt = editingConfirmTime && confirmPlayAt ? new Date(confirmPlayAt) : null;
    if (editingConfirmTime && (!parsedPlayAt || Number.isNaN(parsedPlayAt.getTime()))) {
      setError("Enter a valid play date and time.");
      return;
    }
    setBusyAction("confirm");
    try {
      const timeZone = getBrowserTimeZone();
      const response = await fetch(`/api/polls/${data.poll.id}/confirm`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          confirmedOptionId: confirmOptionId,
          notify: true,
          timeZone,
          ...(parsedPlayAt ? { playAt: parsedPlayAt.toISOString() } : {}),
        }),
      });
      const payload = (await response.json().catch(() => ({}))) as {
        error?: string;
        poll?: SerializedCourtPollDetails;
        notification?: NotificationDispatchSummary | null;
      };
      if (!response.ok || !payload.poll) {
        setError(payload.error || "Could not confirm court.");
        return;
      }
      setData(payload.poll);
      setShowConfirmSheet(false);
      setEditingConfirmTime(false);
      setFeedback(`Venue confirmed.${formatNotificationSummary(payload.notification ?? null)}`);
    } catch {
      setError("Network error while confirming venue.");
    } finally {
      setBusyAction(null);
    }
  }

  async function handleSuggestCourt(event?: React.FormEvent) {
    event?.preventDefault();
    setError(null);
    setFeedback(null);
    const trimmedName = suggestLocation.courtName.trim();
    if (!trimmedName) {
      setError("Enter a court name to add.");
      return;
    }
    let slotPlayAtIso: string | undefined;
    if (isOpenSignup) {
      const parsedSlot = suggestPlayAt ? new Date(suggestPlayAt) : null;
      if (!parsedSlot || Number.isNaN(parsedSlot.getTime())) {
        setError("Enter a valid date and time for this slot.");
        return;
      }
      slotPlayAtIso = parsedSlot.toISOString();
    }
    setBusyAction("suggest");
    try {
      const response = await fetch(`/api/polls/${data.poll.id}/options`, {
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
        setError(payload.error || "Could not add court option.");
        return;
      }
      const addedOption = payload.poll.options.find(
        (opt) =>
          opt.courtName.trim().toLowerCase() === trimmedName.toLowerCase() &&
          (!slotPlayAtIso || opt.playAt === slotPlayAtIso),
      ) ?? payload.poll.options.at(-1);
      setData(payload.poll);
      if (addedOption && inAudience) {
        setCantMakeIt(false);
        setSelectedOptionIds((prev) =>
          prev.includes(addedOption.id) ? prev : [...prev, addedOption.id],
        );
      }
      setSuggestLocation({
        courtName: "",
        address: null,
        latitude: null,
        longitude: null,
      });
      setShowSuggestForm(false);
      setFeedback(`Added ${trimmedName} to the poll.`);
    } catch {
      setError("Network error while adding court option.");
    } finally {
      setBusyAction(null);
    }
  }

  const relativeDayOptions = useMemo(
    () => buildRelativeDayOptions(data.poll.playAt),
    [data.poll.playAt],
  );

  function openSuggestTimeForm() {
    setError(null);
    const base = new Date(data.poll.playAt);
    const nextHour = Number.isNaN(base.getTime())
      ? new Date()
      : new Date(base.getTime() + 60 * 60 * 1000);
    setSuggestTimeClock(toLocalTimeValue(nextHour));
    setSuggestTimeDate(toLocalDateKey(nextHour));
    setShowSuggestTimeForm(true);
  }

  async function handleSuggestTime(event?: React.FormEvent) {
    event?.preventDefault();
    setError(null);
    setFeedback(null);
    const combined = `${suggestTimeDate}T${suggestTimeClock}`;
    const parsed = suggestTimeDate && suggestTimeClock ? new Date(combined) : null;
    if (!parsed || Number.isNaN(parsed.getTime())) {
      setError("Enter a valid date and time.");
      return;
    }
    setBusyAction("suggestTime");
    try {
      const response = await fetch(`/api/polls/${data.poll.id}/time-suggestions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          playAt: parsed.toISOString(),
          timeZone: getBrowserTimeZone(),
        }),
      });
      const payload = (await response.json().catch(() => ({}))) as {
        error?: string;
        poll?: SerializedCourtPollDetails;
      };
      if (!response.ok || !payload.poll) {
        setError(payload.error || "Could not suggest a new time.");
        return;
      }
      setData(payload.poll);
      setShowSuggestTimeForm(false);
    } catch {
      setError("Network error while suggesting a new time.");
    } finally {
      setBusyAction(null);
    }
  }

  async function handleToggleTimeVote(suggestionId: string) {
    if (!data.isVotingOpen || (!inAudience && !isHost) || busyAction !== null) return;
    setError(null);
    setFeedback(null);
    setBusyAction("voteTime");
    try {
      const response = await fetch(
        `/api/polls/${data.poll.id}/time-suggestions/${suggestionId}/vote`,
        { method: "POST" },
      );
      const payload = (await response.json().catch(() => ({}))) as {
        error?: string;
        poll?: SerializedCourtPollDetails;
      };
      if (!response.ok || !payload.poll) {
        setError(payload.error || "Could not update time vote.");
        return;
      }
      setData(payload.poll);
    } catch {
      setError("Network error while updating time vote.");
    } finally {
      setBusyAction(null);
    }
  }

  async function handleDeleteTimeSuggestion(suggestionId: string) {
    if (!data.isVotingOpen || busyAction !== null) return;
    setError(null);
    setFeedback(null);
    setBusyAction("deleteTime");
    try {
      const response = await fetch(
        `/api/polls/${data.poll.id}/time-suggestions/${suggestionId}`,
        { method: "DELETE" },
      );
      const payload = (await response.json().catch(() => ({}))) as {
        error?: string;
        poll?: SerializedCourtPollDetails;
      };
      if (!response.ok || !payload.poll) {
        setError(payload.error || "Could not remove suggested time.");
        return;
      }
      setData(payload.poll);
    } catch {
      setError("Network error while removing suggested time.");
    } finally {
      setBusyAction(null);
    }
  }

  async function handleDeletePoll() {
    setError(null);
    setFeedback(null);
    setBusyAction("delete");
    try {
      const response = await fetch(`/api/polls/${data.poll.id}`, {
        method: "DELETE",
      });
      const payload = (await response.json().catch(() => ({}))) as { error?: string };
      if (!response.ok) {
        setError(payload.error || "Could not delete poll.");
        return;
      }
      router.push(`/g/${data.poll.groupId}?tab=polls`);
      router.refresh();
    } catch {
      setError("Network error while deleting poll.");
    } finally {
      setBusyAction(null);
    }
  }

  async function handleShareLink() {
    setShareFeedback(null);
    const url = typeof window !== "undefined" ? window.location.href : "";
    if (!url) return;
    try {
      if (navigator.share) {
        await navigator.share({
          title: data.poll.title || groupName,
          url,
        });
        setShareFeedback("Poll link shared.");
        return;
      }
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(url);
        setShareFeedback("Poll link copied to clipboard.");
        return;
      }
      setShareFeedback(url);
    } catch {
      // User cancelled native share sheet
    }
  }

  const deadlinePassed = !data.isVotingOpen && data.poll.status === "published";

  return (
    <div data-hydrated={mounted ? "true" : "false"} className="space-y-5">
      <header className="rounded-2xl border-[3px] border-black bg-white p-5 space-y-3">
        <div className="flex items-start justify-between gap-2.5">
          <h1 className="min-w-0 flex-1 font-display text-2xl sm:text-3xl font-black uppercase text-black leading-tight">
            {data.poll.title || groupName}
          </h1>
          <div className="flex items-center gap-2 shrink-0">
            {data.poll.status !== "draft" && (
              <button
                type="button"
                onClick={handleShareLink}
                data-testid="share-poll-link-button"
                className="inline-flex h-9 items-center gap-1.5 px-3 rounded-xl border-2 border-black bg-white hover:bg-neutral-100 text-xs font-black text-black shadow-[2px_2px_0px_0px_#000] active:translate-x-0.5 active:translate-y-0.5 transition-[transform,background-color,box-shadow,border-color,color,opacity] cursor-pointer"
              >
                <ShareIcon className="w-3.5 h-3.5 shrink-0 stroke-[2.5]" />
                <span>Share</span>
              </button>
            )}
            <div className="relative inline-block shrink-0" ref={menuRef}>
              <button
                type="button"
                onClick={() => setMenuOpen((prev) => !prev)}
                aria-label="Poll options"
                aria-expanded={menuOpen}
                data-testid="poll-options-menu-button"
                className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl border-2 border-black bg-white text-xl font-black leading-none shadow-[2px_2px_0px_0px_#000] hover:bg-[#ccff00] active:translate-x-0.5 active:translate-y-0.5 select-none transition-colors"
              >
                ···
              </button>
              {menuOpen && (
                <div
                  role="menu"
                  aria-label="Poll actions"
                  className="absolute right-0 top-full mt-1.5 z-40 w-[230px] max-w-[calc(100vw-32px)] rounded-[20px] border-[2.5px] border-black bg-[#FFFDF6] p-2 space-y-0.5 dropdown-animate"
                >
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMenuOpen(false);
                      setShowManageNotificationsSheet(true);
                    }}
                    data-testid="manage-notifications-menu-button"
                    className="flex w-full min-h-[48px] items-center gap-3 rounded-xl px-3 py-2 text-left text-[15px] font-semibold text-black hover:bg-[#F0EEE7] active:bg-[#EAE5D9] transition-colors duration-150 cursor-pointer select-none"
                  >
                    <BellIcon className="w-[18px] h-[18px] shrink-0 text-black stroke-2" />
                    <span>Poll Notifications</span>
                  </button>
                  {canDelete && (
                    <button
                      type="button"
                      role="menuitem"
                      disabled={busyAction !== null}
                      onClick={() => {
                        setMenuOpen(false);
                        setConfirmingDelete(true);
                      }}
                      data-testid="delete-poll-button"
                      className="flex w-full min-h-[48px] items-center gap-3 rounded-xl px-3 py-2 text-left text-[15px] font-semibold text-[#E32929] hover:bg-[#F0EEE7] active:bg-[#EAE5D9] transition-colors duration-150 cursor-pointer select-none disabled:opacity-50"
                    >
                      <Trash2Icon className="w-[18px] h-[18px] shrink-0 text-[#E32929] stroke-2" />
                      <span>Delete Poll</span>
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>

        <div className="space-y-1">
          <p className="text-sm font-bold text-neutral-700">
            <span className="uppercase tracking-wide text-xs font-black text-neutral-500 mr-2">
              {isOpenSignup ? "Starts" : "Play"}
            </span>
            <PollTimeDate
              date={data.poll.playAt}
              timeClassName="text-lg font-black text-black tabular-nums"
              dateClassName="text-sm font-semibold text-neutral-500"
            />
          </p>
          {isOpenSignup ? (
            <p className="text-xs font-bold text-neutral-600">
              Open signup · {data.options.length} {data.options.length === 1 ? "slot" : "slots"} · {data.totalResponded} of {data.audienceCount} responded
            </p>
          ) : (
            <>
              <p className="text-sm font-bold text-neutral-700">
                <span className="uppercase tracking-wide text-xs font-black text-neutral-500 mr-2">
                  {data.isVotingOpen ? "Vote by" : "Voting closed"}
                </span>
                <PollTimeDate
                  date={data.poll.votingDeadline}
                  timeClassName={`text-base font-black tabular-nums ${
                    data.isVotingOpen ? "text-black" : "text-neutral-600"
                  }`}
                  dateClassName="text-sm font-semibold text-neutral-500"
                />
              </p>
              <p className="pt-0.5 text-xs font-bold text-neutral-600">
                {data.totalResponded} of {data.audienceCount} responded
              </p>
            </>
          )}
        </div>

        {(data.timeSuggestions.length > 0 || showSuggestTimeForm) && (
          <div
            data-testid="suggested-times-list"
            className="border-t border-neutral-200 pt-3.5 space-y-2.5"
          >
            {data.timeSuggestions.length > 0 && (
              <>
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-black uppercase tracking-wide text-neutral-500">
                    Alternate times
                  </p>
                  {data.poll.status !== "draft" &&
                    data.isVotingOpen &&
                    (inAudience || isHost) &&
                    !showSuggestTimeForm && (
                      <button
                        type="button"
                        onClick={openSuggestTimeForm}
                        data-testid="suggest-new-time-button"
                        className="text-sm font-black text-black hover:underline cursor-pointer"
                      >
                        + Suggest time
                      </button>
                    )}
                </div>

                <div className="space-y-2">
                  {data.timeSuggestions.map((suggestion) => {
                    const canVoteTime = data.isVotingOpen && (inAudience || isHost);
                    return (
                      <div
                        key={suggestion.id}
                        data-testid={`time-suggestion-${suggestion.id}`}
                        className="flex items-center justify-between gap-3 rounded-2xl bg-[#F6F5EE] px-4 py-3"
                      >
                        <div className="min-w-0">
                          <p className="leading-snug">
                            <PollTimeDate
                              date={suggestion.proposedPlayAt}
                              timeClassName="text-base font-black text-black tabular-nums"
                              dateClassName="text-base font-bold text-neutral-500"
                            />
                          </p>
                          <p className="mt-0.5 text-xs font-semibold text-neutral-500 truncate">
                            Suggested by {suggestion.suggestedByName}
                          </p>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          {canVoteTime ? (
                            <button
                              type="button"
                              disabled={busyAction !== null}
                              onClick={() => void handleToggleTimeVote(suggestion.id)}
                              aria-pressed={suggestion.votedByMe}
                              aria-label={`Vote for suggested time (${suggestion.voteCount} ${suggestion.voteCount === 1 ? "vote" : "votes"})`}
                              data-testid={`vote-time-suggestion-${suggestion.id}`}
                              className={`shrink-0 rounded-full border-2 border-black px-3.5 py-1 font-mono text-xs font-black uppercase tabular-nums shadow-[2px_2px_0px_0px_#000] active:translate-x-0.5 active:translate-y-0.5 transition-[transform,background-color,box-shadow,border-color,color,opacity] cursor-pointer disabled:opacity-50 ${
                                suggestion.votedByMe
                                  ? "bg-[#ccff00] text-black"
                                  : "bg-white text-black hover:bg-neutral-100"
                              }`}
                            >
                              {suggestion.voteCount}{" "}
                              {suggestion.voteCount === 1 ? "vote" : "votes"}
                            </button>
                          ) : (
                            <span className="shrink-0 rounded-full border border-neutral-300 bg-white px-3.5 py-1 font-mono text-xs font-black uppercase text-neutral-700 tabular-nums">
                              {suggestion.voteCount}{" "}
                              {suggestion.voteCount === 1 ? "vote" : "votes"}
                            </span>
                          )}
                          {data.isVotingOpen && suggestion.suggestedByMe && (
                            <button
                              type="button"
                              disabled={busyAction !== null}
                              onClick={() => void handleDeleteTimeSuggestion(suggestion.id)}
                              aria-label="Remove suggested time"
                              title="Remove suggested time"
                              data-testid={`delete-time-suggestion-${suggestion.id}`}
                              className="inline-flex h-7 w-7 items-center justify-center rounded-full text-neutral-500 hover:bg-neutral-200 hover:text-black transition-colors cursor-pointer disabled:opacity-50"
                            >
                              <XIcon className="h-3.5 w-3.5 stroke-[2.5]" />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </>
            )}

            {showSuggestTimeForm && (
              <form
                onSubmit={handleSuggestTime}
                data-testid="suggest-time-inline-form"
                className="rounded-2xl bg-[#F6F5EE] p-3.5 space-y-3"
              >
                <div className="grid grid-cols-2 gap-2.5">
                  <input
                    type="time"
                    required
                    aria-label="Suggested play time"
                    value={suggestTimeClock}
                    onChange={(e) => setSuggestTimeClock(e.target.value)}
                    data-testid="suggest-new-time-clock-input"
                    className="w-full rounded-xl border-2 border-black bg-white px-3 py-2.5 text-sm font-black text-black tabular-nums focus:outline-none focus:ring-2 focus:ring-black"
                  />
                  <select
                    aria-label="Suggested play day"
                    value={suggestTimeDate}
                    onChange={(e) => setSuggestTimeDate(e.target.value)}
                    data-testid="suggest-new-time-day-select"
                    className="w-full rounded-xl border-2 border-black bg-white px-3 py-2.5 text-sm font-black text-black focus:outline-none focus:ring-2 focus:ring-black cursor-pointer"
                  >
                    {relativeDayOptions.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex items-center justify-end gap-4">
                  <button
                    type="button"
                    disabled={busyAction === "suggestTime"}
                    onClick={() => setShowSuggestTimeForm(false)}
                    className="text-sm font-bold text-neutral-500 hover:text-black cursor-pointer disabled:opacity-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={busyAction !== null}
                    data-testid="submit-suggest-time-button"
                    className="rounded-xl bg-black hover:bg-neutral-800 px-4 py-2 text-sm font-black text-[#ccff00] transition-colors cursor-pointer disabled:opacity-50"
                  >
                    {busyAction === "suggestTime" ? "Adding..." : "Add time"}
                  </button>
                </div>
              </form>
            )}
          </div>
        )}

        {data.poll.status !== "draft" &&
          data.isVotingOpen &&
          (inAudience || isHost) &&
          data.timeSuggestions.length === 0 &&
          !showSuggestTimeForm && (
            <button
              type="button"
              onClick={openSuggestTimeForm}
              data-testid="suggest-new-time-button"
              className="inline-flex w-full items-center justify-center gap-2 py-2.5 px-4 rounded-xl border-2 border-black bg-white hover:bg-neutral-100 text-sm font-bold text-black shadow-[2px_2px_0px_0px_#000] active:translate-x-0.5 active:translate-y-0.5 transition-[transform,background-color,box-shadow,border-color,color,opacity] cursor-pointer"
            >
              <CalendarIcon className="w-4 h-4 shrink-0 stroke-[2.5]" />
              <span>Suggest new time</span>
            </button>
          )}

        {shareFeedback && (
          <p role="status" className="text-xs font-bold text-[#3f6212]">
            {shareFeedback}
          </p>
        )}
      </header>

      {confirmedOption && (() => {
        const confirmedMapHref = buildExternalMapUrl({
          courtName: confirmedOption.courtName,
          address: confirmedOption.address,
          latitude: confirmedOption.latitude,
          longitude: confirmedOption.longitude,
          mapUrl: confirmedOption.mapUrl,
          preferAppleMaps,
        });
        const confirmedDistance =
          viewerCoords && confirmedOption.latitude !== null && confirmedOption.longitude !== null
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
                    isConfirmed || checked
                      ? "bg-[#ecfccb]"
                      : "bg-white"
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
                          className="inline-flex h-[22px] items-center gap-1 text-xs font-black uppercase tracking-wide text-neutral-700 hover:text-black underline decoration-2 underline-offset-2 shrink-0"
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

                  {(() => {
                    const availableSaved = savedCourts.filter(
                      (court) =>
                        !data.options.some(
                          (opt) =>
                            opt.courtName.trim().toLowerCase() ===
                            court.courtName.trim().toLowerCase(),
                        ),
                    );
                    if (availableSaved.length === 0) return null;
                    return (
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
                    );
                  })()}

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
                      className="w-full rounded-xl border-2 border-black bg-white px-3 sm:px-4 py-3 text-sm font-bold text-black focus:outline-none focus:ring-2 focus:ring-[#ccff00]"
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
                      disabled={busyAction !== null}
                      data-testid="submit-suggest-court-button"
                      className="px-4 py-2.5 rounded-xl border-2 border-black bg-black hover:bg-neutral-800 text-[#ccff00] text-sm font-black shadow-[2px_2px_0px_0px_#000] active:translate-x-0.5 active:translate-y-0.5 cursor-pointer disabled:opacity-50"
                    >
                      {busyAction === "suggest" ? "Adding..." : isOpenSignup ? "Add slot" : "Add court"}
                    </button>
                  </div>
                </form>
              )}
            </div>
          )}

          {data.isVotingOpen && (() => {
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
                  data.myResponse ? "Update signup" : "Save signup"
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
        <section
          data-testid="host-confirm-trigger-card"
          className="rounded-2xl border-[3px] border-black bg-[#FFFDF7] p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3"
        >
          <div className="min-w-0 space-y-0.5">
            <h2 className="font-display text-lg font-black uppercase text-black">
              Finalize court
            </h2>
            <p className="text-xs font-bold text-neutral-700">
              {leadingOption
                ? `Leading: ${leadingOption.courtName} (${leadingOption.voteCount} ${leadingOption.voteCount === 1 ? "vote" : "votes"})`
                : "Ready to lock in a court and notify the group?"}
            </p>
          </div>
          <button
            type="button"
            disabled={busyAction !== null}
            onClick={handleOpenConfirmSheet}
            data-testid="open-confirm-venue-button"
            className="w-full sm:w-auto py-2.5 px-4 rounded-xl bg-black hover:bg-neutral-800 text-[#ccff00] border-2 border-black text-sm font-black shadow-[3px_3px_0px_0px_#000] active:translate-x-0.5 active:translate-y-0.5 transition-[transform,background-color,box-shadow,border-color,color,opacity] cursor-pointer disabled:opacity-50"
          >
            Pick Final Court →
          </button>
        </section>
      )}

      <BottomSheet
        isOpen={showConfirmSheet}
        onClose={() => {
          if (busyAction !== "confirm") setShowConfirmSheet(false);
        }}
        ariaLabel="Pick final court"
        dataTestId="host-confirm-panel"
      >
        <div className="space-y-4">
          <h2 className="font-display text-xl sm:text-2xl font-black uppercase text-black">
            Pick final court
          </h2>

          <div className="space-y-2">
            {data.options.map((option) => {
              const isLeader = maxVotes > 0 && option.voteCount === maxVotes;
              return (
                <label
                  key={option.id}
                  className={`flex items-center justify-between gap-3 rounded-xl border-2 border-black px-3.5 py-2.5 cursor-pointer ${
                    confirmOptionId === option.id ? "bg-[#fef08a]" : "bg-white"
                  }`}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <input
                      type="radio"
                      name="confirm-court"
                      value={option.id}
                      checked={confirmOptionId === option.id}
                      onChange={() => setConfirmOptionId(option.id)}
                      className="h-4 w-4 accent-black shrink-0"
                    />
                    <span className="text-sm font-black text-black truncate">
                      {option.courtName}
                    </span>
                    {isLeader && (
                      <span className="shrink-0 rounded-md border border-black bg-[#ccff00] px-1.5 py-0.5 text-[10px] font-black uppercase leading-none text-black">
                        Most votes
                      </span>
                    )}
                  </span>
                  <span className="font-mono text-xs font-black text-neutral-700 shrink-0">
                    {option.voteCount} {option.voteCount === 1 ? "vote" : "votes"}
                  </span>
                </label>
              );
            })}
          </div>

          <div className="rounded-xl border-2 border-black bg-[#FFFDF7] px-3.5 py-2.5 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-bold text-neutral-700">
                <span className="uppercase tracking-wide text-[10px] font-black text-neutral-500 mr-1.5">
                  Play time
                </span>
                <PollTimeDate
                  date={editingConfirmTime && confirmPlayAt ? confirmPlayAt : data.poll.playAt}
                  timeClassName="text-sm font-black text-black tabular-nums"
                  dateClassName="text-xs font-semibold text-neutral-500"
                />
              </p>
              <button
                type="button"
                onClick={() => {
                  if (editingConfirmTime) {
                    setConfirmPlayAt(toLocalDateTimeInput(data.poll.playAt));
                    setEditingConfirmTime(false);
                  } else {
                    setEditingConfirmTime(true);
                  }
                }}
                data-testid="toggle-confirm-time-button"
                className="shrink-0 text-xs font-black text-black underline decoration-2 underline-offset-2 hover:text-neutral-700 cursor-pointer"
              >
                {editingConfirmTime ? "Keep original" : "Change time"}
              </button>
            </div>

            {data.timeSuggestions.length > 0 && (
              <div className="space-y-1.5 pt-1 border-t border-neutral-200">
                <p className="text-[10px] font-black uppercase tracking-wide text-neutral-500">
                  Use a suggested time
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {data.timeSuggestions.map((ts) => (
                    <button
                      key={ts.id}
                      type="button"
                      onClick={() => {
                        setConfirmPlayAt(toLocalDateTimeInput(ts.proposedPlayAt));
                        setEditingConfirmTime(true);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg border-2 border-black bg-white hover:bg-[#fef08a] px-2.5 py-1 text-xs font-bold text-black shadow-[2px_2px_0px_0px_#000] active:translate-x-0.5 active:translate-y-0.5 cursor-pointer"
                    >
                      <PollTimeDate
                        date={ts.proposedPlayAt}
                        timeClassName="font-black text-black tabular-nums"
                        dateClassName="text-[11px] font-semibold text-neutral-600"
                      />
                      <span className="font-mono text-[11px] font-black text-neutral-700">
                        ({ts.voteCount})
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {editingConfirmTime && (
              <input
                id="confirm-play-at"
                type="datetime-local"
                aria-label="Adjusted play date and time"
                value={confirmPlayAt}
                onChange={(e) => setConfirmPlayAt(e.target.value)}
                data-testid="confirm-play-at-input"
                className="w-full rounded-xl border-2 border-black bg-white px-3 py-2 text-sm font-bold text-black focus:outline-none focus:ring-2 focus:ring-black"
              />
            )}
          </div>

          {error && (
            <p role="alert" className="rounded-xl border-2 border-red-700 bg-red-50 px-3 py-2 text-xs font-bold text-red-800">
              {error}
            </p>
          )}

          <div className="space-y-1.5">
            <button
              type="button"
              disabled={busyAction !== null || !confirmOptionId}
              onClick={handleConfirmAndNotify}
              data-testid="confirm-and-notify-button"
              className="w-full py-3 px-5 rounded-xl bg-black hover:bg-neutral-800 text-[#ccff00] border-2 border-black text-sm font-black shadow-[3px_3px_0px_0px_#000] active:translate-x-0.5 active:translate-y-0.5 transition-[transform,background-color,box-shadow,border-color,color,opacity] cursor-pointer disabled:opacity-50"
            >
              {busyAction === "confirm"
                ? "Confirming..."
                : selectedConfirmOption
                  ? `Confirm ${selectedConfirmOption.courtName} & Notify`
                  : "Confirm & Notify"}
            </button>
            <p className="text-center text-[11px] font-bold text-neutral-600">
              Closes voting and alerts the group.
            </p>
          </div>
        </div>
      </BottomSheet>

      {feedback && (
        <p role="status" className="rounded-xl border-2 border-black bg-[#ecfccb] px-4 py-3 text-sm font-bold text-black">
          {feedback}
        </p>
      )}
      {error && (
        <p role="alert" className="rounded-xl border-2 border-red-700 bg-red-50 px-4 py-3 text-sm font-bold text-red-800">
          {error}
        </p>
      )}

      <BottomSheet
        isOpen={showManageNotificationsSheet}
        onClose={() => setShowManageNotificationsSheet(false)}
        ariaLabel="Manage notifications"
        dataTestId="manage-notifications-sheet"
      >
        <div className="space-y-3">
          <PushAlertsControl
            variant="settings"
            initialEnabled={initialPushEnabled}
            groupId={data.poll.groupId}
            pollId={data.poll.id}
            scopeLabel={groupName}
          />
        </div>
      </BottomSheet>

      <ConfirmDialog
        isOpen={confirmingDelete}
        onClose={() => {
          if (busyAction !== "delete") setConfirmingDelete(false);
        }}
        onConfirm={() => {
          void handleDeletePoll();
        }}
        title="Delete Poll"
        description="Are you sure you want to delete this court poll? All court options and votes will be permanently removed. This action cannot be undone."
        confirmText={busyAction === "delete" ? "Deleting..." : "Delete Poll"}
        cancelText="Cancel"
        confirmVariant="danger"
        confirmDataTestId="confirm-delete-poll-button"
        dataTestId="delete-poll-confirm"
        disabled={busyAction === "delete"}
      />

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
