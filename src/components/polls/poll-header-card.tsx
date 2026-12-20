"use client";

import React, { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { BellIcon, BellOffIcon, ShareIcon, Trash2Icon } from "@/components/ui/icons";
import { BottomSheet } from "@/components/ui/bottom-sheet";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { useDevicePush } from "@/components/notifications/use-device-push";
import type { SerializedCourtPollDetails } from "@/lib/polls/types";
import { AlternateTimesSection } from "./alternate-times-section";
import { PollNotificationPreferencesCard } from "./poll-notification-preferences-card";
import { PollTimeDate } from "./poll-time-date";

export function PollHeaderCard({
  data,
  groupName,
  isHost,
  canDelete,
  inAudience,
  initialPushEnabled,
  busy,
  onPollUpdated,
  onError,
  onClearFeedback,
}: {
  data: SerializedCourtPollDetails;
  groupName: string;
  isHost: boolean;
  canDelete: boolean;
  inAudience: boolean;
  initialPushEnabled: boolean;
  busy: boolean;
  onPollUpdated: (poll: SerializedCourtPollDetails) => void;
  onError: (message: string | null) => void;
  onClearFeedback: () => void;
}) {
  const router = useRouter();
  const push = useDevicePush(initialPushEnabled);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const [showManageNotificationsSheet, setShowManageNotificationsSheet] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [shareFeedback, setShareFeedback] = useState<string | null>(null);

  const isOpenSignup = data.poll.pollType === "open_signup";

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

  async function handleDeletePoll() {
    onError(null);
    onClearFeedback();
    setDeleting(true);
    try {
      const response = await fetch(`/api/polls/${data.poll.id}`, {
        method: "DELETE",
      });
      const payload = (await response.json().catch(() => ({}))) as { error?: string };
      if (!response.ok) {
        onError(payload.error || "Could not delete poll.");
        return;
      }
      router.push(`/g/${data.poll.groupId}?tab=polls`);
      router.refresh();
    } catch {
      onError("Network error while deleting poll.");
    } finally {
      setDeleting(false);
    }
  }

  return (
    <>
      <header className="rounded-2xl border-2 border-black bg-surface p-5 space-y-3">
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
                className="inline-flex h-9 items-center gap-1.5 px-3 rounded-xl border-2 border-black bg-white hover:bg-neutral-100 text-xs font-black text-black shadow-[2px_2px_0px_0px_#000] active:translate-x-0.5 active:translate-y-0.5 transition-[transform,background-color,box-shadow] cursor-pointer"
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
                className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl border-2 border-black bg-white text-xl font-black leading-none shadow-[2px_2px_0px_0px_#000] hover:bg-accent active:translate-x-0.5 active:translate-y-0.5 select-none transition-colors"
              >
                ···
              </button>
              {menuOpen && (
                <div
                  role="menu"
                  aria-label="Poll actions"
                  className="absolute right-0 top-full mt-1.5 z-40 w-[260px] max-w-[calc(100vw-32px)] rounded-[20px] border-[2.5px] border-black bg-white p-2 space-y-0.5 dropdown-animate"
                >
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMenuOpen(false);
                      setShowManageNotificationsSheet(true);
                    }}
                    data-testid="manage-notifications-menu-button"
                    data-push-enabled={push.enabled ? "true" : "false"}
                    className="flex w-full min-h-[48px] items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-[15px] font-semibold text-black hover:bg-menu-hover active:bg-menu-active transition-colors duration-150 cursor-pointer select-none"
                  >
                    <span className="flex items-center gap-3 min-w-0">
                      {push.enabled ? (
                        <BellIcon className="w-[18px] h-[18px] shrink-0 text-black stroke-2" />
                      ) : (
                        <BellOffIcon className="w-[18px] h-[18px] shrink-0 text-neutral-500 stroke-2" />
                      )}
                      <span className="whitespace-nowrap">Poll Notifications</span>
                    </span>
                    <span
                      className={`inline-flex items-center gap-1.5 shrink-0 text-xs font-black ${
                        push.enabled ? "text-lime-800" : "text-neutral-500"
                      }`}
                    >
                      <span
                        aria-hidden="true"
                        className={`inline-block h-2 w-2 rounded-full ${
                          push.enabled ? "bg-lime-600" : "bg-danger-text"
                        }`}
                      />
                      <span>{push.enabled ? "On" : "Off"}</span>
                    </span>
                  </button>
                  {canDelete && (
                    <button
                      type="button"
                      role="menuitem"
                      disabled={busy || deleting}
                      onClick={() => {
                        setMenuOpen(false);
                        setConfirmingDelete(true);
                      }}
                      data-testid="delete-poll-button"
                      className="flex w-full min-h-[48px] items-center gap-3 rounded-xl px-3 py-2 text-left text-[15px] font-semibold text-danger-text hover:bg-menu-hover active:bg-menu-active transition-colors duration-150 cursor-pointer select-none disabled:opacity-50"
                    >
                      <Trash2Icon className="w-[18px] h-[18px] shrink-0 text-danger-text stroke-2" />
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

        <AlternateTimesSection
          pollId={data.poll.id}
          playAt={data.poll.playAt}
          status={data.poll.status}
          isVotingOpen={data.isVotingOpen}
          canInteract={inAudience || isHost}
          timeSuggestions={data.timeSuggestions}
          disabled={busy || deleting}
          onPollUpdated={onPollUpdated}
          onError={onError}
          onClearFeedback={onClearFeedback}
        />

        {shareFeedback && (
          <p role="status" className="text-xs font-bold text-lime-800">
            {shareFeedback}
          </p>
        )}
      </header>

      <BottomSheet
        isOpen={showManageNotificationsSheet}
        onClose={() => setShowManageNotificationsSheet(false)}
        ariaLabel="Manage notifications"
        dataTestId="manage-notifications-sheet"
      >
        <div className="space-y-3">
          <PollNotificationPreferencesCard
            push={push}
            groupId={data.poll.groupId}
            pollId={data.poll.id}
            scopeLabel={groupName}
          />
        </div>
      </BottomSheet>

      <ConfirmDialog
        isOpen={confirmingDelete}
        onClose={() => {
          if (!deleting) setConfirmingDelete(false);
        }}
        onConfirm={() => {
          void handleDeletePoll();
        }}
        title="Delete Poll"
        description="Are you sure you want to delete this court poll? All court options and votes will be permanently removed. This action cannot be undone."
        confirmText={deleting ? "Deleting..." : "Delete Poll"}
        cancelText="Cancel"
        confirmVariant="danger"
        confirmDataTestId="confirm-delete-poll-button"
        dataTestId="delete-poll-confirm"
        disabled={deleting}
      />
    </>
  );
}
