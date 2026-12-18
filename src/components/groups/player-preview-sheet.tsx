"use client";

import React, { useState } from "react";
import Link from "next/link";
import type { GroupOrganizerRecord, PlayerRecord } from "@/lib/domain/types";
import { formatDupr } from "@/lib/domain/rating-display";
import { parseProfileVisibilitySettings } from "@/lib/privacy/profile-visibility";
import { AvatarContent } from "@/components/players/avatar-content";
import { BottomSheet } from "@/components/ui/bottom-sheet";
import { getAvatarBgClass } from "@/lib/domain/avatar";
import {
  CheckIcon,
  LinkIcon,
  PinIcon,
  PinOffIcon,
  ShareIcon,
  Trash2Icon,
} from "@/components/ui/icons";

export function canViewGroupPlayerDetails(
  player: PlayerRecord,
  currentAccountId?: string | null,
  isGroupMember = true,
): boolean {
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
}

export interface PlayerPreviewSheetProps {
  isOpen: boolean;
  onClose: () => void;
  player: PlayerRecord | null;
  rank?: number | null;
  organizer?: GroupOrganizerRecord | null;
  canViewDetails?: boolean;
  isPinned?: boolean;
  canManage?: boolean;
  canRemove?: boolean;
  isPending?: boolean;
  onTogglePin?: (playerId: string) => void;
  onLinkGuest?: (player: PlayerRecord) => void;
  onEditGuest?: (player: PlayerRecord) => void;
  onRemovePlayer?: (player: PlayerRecord) => void;
}

export function PlayerPreviewSheet({
  isOpen,
  onClose,
  player,
  rank = null,
  organizer = null,
  canViewDetails = true,
  isPinned = false,
  canManage = false,
  canRemove = false,
  isPending = false,
  onTogglePin,
  onLinkGuest,
  onRemovePlayer,
}: PlayerPreviewSheetProps) {
  const [renderedPlayer, setRenderedPlayer] = useState<PlayerRecord | null>(player);
  const [prevIsOpen, setPrevIsOpen] = useState(isOpen);
  const [prevPlayer, setPrevPlayer] = useState<PlayerRecord | null>(player);
  const [shareCopied, setShareCopied] = useState(false);

  if (isOpen !== prevIsOpen || player !== prevPlayer) {
    setPrevIsOpen(isOpen);
    setPrevPlayer(player);
    setShareCopied(false);
    if (isOpen && player) {
      setRenderedPlayer(player);
    }
  }

  const activePlayer = isOpen && player ? player : renderedPlayer;
  if (!activePlayer) {
    return null;
  }
  const playerUsername = activePlayer.username || organizer?.username || null;
  const trimmedName = activePlayer.name.trim();
  const hasDisplayName = Boolean(trimmedName);
  const primaryTitle = hasDisplayName
    ? trimmedName
    : playerUsername
      ? `@${playerUsername}`
      : "Player";
  const secondaryHandle = hasDisplayName && playerUsername ? `@${playerUsername}` : null;

  const hasLinkedAccount = Boolean(activePlayer.accountId && playerUsername);
  const gamesPlayed = activePlayer.ratedGamesPlayed ?? 0;
  const ratingDisplay = canViewDetails && Number.isFinite(activePlayer.rating)
    ? formatDupr(activePlayer.rating)
    : "—";
  const rankDisplay = canViewDetails && rank !== null && rank > 0 ? `#${rank}` : "—";

  return (
    <BottomSheet
      isOpen={isOpen}
      onClose={onClose}
      onCloseEnd={() => {
        if (!isOpen) {
          setRenderedPlayer(null);
        }
      }}
      ariaLabel={`Player preview for ${primaryTitle}`}
      dataTestId="player-preview-sheet"
      closeButtonTestId="close-player-preview-button"
      closeButtonAriaLabel="Close player preview"
      desktopVariant="right"
    >
      <div className="space-y-5">
        {/* Identity Header */}
        <div className="flex items-center gap-3.5 min-w-0">
          <div className={`w-14 h-14 rounded-full border-2 border-black ${getAvatarBgClass(activePlayer.name, activePlayer.avatarColor)} flex items-center justify-center font-black text-lg text-black shrink-0 select-none`}>
            <AvatarContent
              name={activePlayer.name}
              avatarIcon={activePlayer.avatarIcon}
              iconClassName="w-6 h-6 text-black"
            />
          </div>
          <div className="min-w-0 flex-1 space-y-0.5">
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="font-display text-xl sm:text-2xl font-black text-black truncate">
                {primaryTitle}
              </h2>
              {organizer && (
                <span
                  className={`rounded-md border-2 border-black px-2 py-0.5 text-xs font-bold whitespace-nowrap shrink-0 ${
                    organizer.isHost ? "bg-[#fde047]" : "bg-[#bae6fd]"
                  }`}
                >
                  {organizer.isHost ? "Host" : "Organizer"}
                </span>
              )}
            </div>
            {(secondaryHandle || (canViewDetails && activePlayer.gender)) && (
              <div className="flex items-center gap-1.5 text-xs font-bold text-neutral-600 flex-wrap">
                {secondaryHandle && <span className="truncate">{secondaryHandle}</span>}
                {secondaryHandle && canViewDetails && activePlayer.gender && (
                  <span aria-hidden="true">·</span>
                )}
                {canViewDetails && activePlayer.gender && (
                  <span>{activePlayer.gender === "male" ? "Male" : activePlayer.gender === "female" ? "Female" : activePlayer.gender}</span>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Quick Stats Summary */}
        <div className="grid grid-cols-3 gap-2.5" data-testid="player-preview-stats">
          <div className="rounded-xl border-2 border-black bg-white p-3 text-center">
            <div className="font-mono text-lg sm:text-xl font-black text-black leading-tight">
              {ratingDisplay}
            </div>
            <div className="text-[11px] font-bold uppercase tracking-wide text-neutral-600 mt-0.5">
              Rating
            </div>
          </div>
          <div className="rounded-xl border-2 border-black bg-white p-3 text-center">
            <div className="font-mono text-lg sm:text-xl font-black text-black leading-tight">
              {gamesPlayed}
            </div>
            <div className="text-[11px] font-bold uppercase tracking-wide text-neutral-600 mt-0.5">
              {gamesPlayed === 1 ? "Game" : "Games"}
            </div>
          </div>
          <div className="rounded-xl border-2 border-black bg-white p-3 text-center">
            <div className="font-mono text-lg sm:text-xl font-black text-black leading-tight">
              {rankDisplay}
            </div>
            <div className="text-[11px] font-bold uppercase tracking-wide text-neutral-600 mt-0.5">
              Rank
            </div>
          </div>
        </div>

        {/* Primary & Secondary Actions */}
        <div className="space-y-2.5">
          {hasLinkedAccount && playerUsername && (
            <Link
              href={`/players/${encodeURIComponent(playerUsername)}`}
              onClick={onClose}
              data-testid="player-preview-full-profile-link"
              className="flex items-center justify-center w-full min-h-[48px] px-4 py-3 rounded-xl border-2 border-black bg-[#ccff00] hover:bg-[#b8eb00] text-black font-black text-sm sm:text-base shadow-[3px_3px_0px_0px_#000] active:translate-x-0.5 active:translate-y-0.5 transition-all"
            >
              View Full Profile →
            </Link>
          )}

          {!activePlayer.accountId && activePlayer.guestShareToken && (
            <Link
              href={`/guests/${encodeURIComponent(activePlayer.guestShareToken)}`}
              onClick={onClose}
              data-testid="player-preview-guest-profile-link"
              className="flex items-center justify-center w-full min-h-[48px] px-4 py-3 rounded-xl border-2 border-black bg-[#ccff00] hover:bg-[#b8eb00] text-black font-black text-sm sm:text-base shadow-[3px_3px_0px_0px_#000] active:translate-x-0.5 active:translate-y-0.5 transition-all"
            >
              View Guest Profile →
            </Link>
          )}

          {!activePlayer.accountId && (Boolean(activePlayer.guestShareToken) || (canManage && Boolean(onLinkGuest))) && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {canManage && onLinkGuest && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onLinkGuest(activePlayer);
                  }}
                  data-testid="player-preview-link-account-button"
                  className="inline-flex items-center justify-center gap-2 w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border-2 border-black bg-white hover:bg-neutral-50 text-black font-bold text-sm shadow-[2px_2px_0px_0px_#000] active:translate-x-0.5 active:translate-y-0.5 transition-all cursor-pointer"
                >
                  <LinkIcon className="w-4 h-4 shrink-0" />
                  <span>Link/Merge Account</span>
                </button>
              )}
              {activePlayer.guestShareToken && (
                <button
                  type="button"
                  onClick={async () => {
                    const url = `${window.location.origin}/guests/${activePlayer.guestShareToken}`;
                    try {
                      if (navigator.share) {
                        await navigator.share({
                          title: `${activePlayer.name} · Guest Profile`,
                          url,
                        });
                        return;
                      }
                    } catch {
                      // Fall back to clipboard
                    }
                    try {
                      await navigator.clipboard.writeText(url);
                      setShareCopied(true);
                      setTimeout(() => setShareCopied(false), 2000);
                    } catch {
                      // Clipboard unavailable
                    }
                  }}
                  data-testid="player-preview-share-profile-button"
                  className="inline-flex items-center justify-center gap-2 w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border-2 border-black bg-white hover:bg-neutral-50 text-black font-bold text-sm shadow-[2px_2px_0px_0px_#000] active:translate-x-0.5 active:translate-y-0.5 transition-all cursor-pointer"
                >
                  {shareCopied ? (
                    <>
                      <CheckIcon className="w-4 h-4 shrink-0" />
                      <span>Link Copied</span>
                    </>
                  ) : (
                    <>
                      <ShareIcon className="w-4 h-4 shrink-0" />
                      <span>Share Profile</span>
                    </>
                  )}
                </button>
              )}
            </div>
          )}

          {(onTogglePin || (canRemove && onRemovePlayer)) && (
            <div className="flex items-center gap-2.5">
              {onTogglePin && (
                <button
                  type="button"
                  onClick={() => onTogglePin(activePlayer.id)}
                  data-testid="player-preview-pin-button"
                  className="flex-1 inline-flex items-center justify-center gap-2 min-h-[44px] px-3.5 py-2.5 rounded-xl border-2 border-black bg-white hover:bg-neutral-50 text-black font-bold text-sm shadow-[2px_2px_0px_0px_#000] active:translate-x-0.5 active:translate-y-0.5 transition-all cursor-pointer"
                >
                  {isPinned ? (
                    <>
                      <PinOffIcon className="w-4 h-4 shrink-0" />
                      <span>Unpin</span>
                    </>
                  ) : (
                    <>
                      <PinIcon className="w-4 h-4 shrink-0" filled={false} />
                      <span>Pin to Top</span>
                    </>
                  )}
                </button>
              )}

              {canRemove && onRemovePlayer && (
                <button
                  type="button"
                  disabled={isPending}
                  onClick={() => {
                    onClose();
                    onRemovePlayer(activePlayer);
                  }}
                  data-testid="player-preview-remove-button"
                  className="flex-1 inline-flex items-center justify-center gap-2 min-h-[44px] px-3.5 py-2.5 rounded-xl border-2 border-black bg-white hover:bg-red-50 text-[#E32929] font-bold text-sm shadow-[2px_2px_0px_0px_#000] active:translate-x-0.5 active:translate-y-0.5 transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <Trash2Icon className="w-4 h-4 shrink-0" />
                  <span className="whitespace-nowrap">{isPending ? "Removing…" : "Remove"}</span>
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </BottomSheet>
  );
}

