"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import type { GroupOrganizerRecord, PlayerRecord } from "@/lib/domain/types";
import { formatDupr } from "@/lib/domain/rating-display";
import { parseProfileVisibilitySettings } from "@/lib/privacy/profile-visibility";
import {
  LinkIcon,
  PencilIcon,
  PinIcon,
  PinOffIcon,
  Trash2Icon,
  UserRoundIcon,
  XIcon,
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

const TRANSITION_DURATION_MS = 220;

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
  onEditGuest,
  onRemovePlayer,
}: PlayerPreviewSheetProps) {
  const [renderedPlayer, setRenderedPlayer] = useState<PlayerRecord | null>(player);
  const [entered, setEntered] = useState(false);
  const [dragOffsetY, setDragOffsetY] = useState(0);
  const [prevIsOpen, setPrevIsOpen] = useState(isOpen);
  const [prevPlayer, setPrevPlayer] = useState<PlayerRecord | null>(player);
  const touchStartYRef = useRef<number | null>(null);

  if (isOpen !== prevIsOpen || player !== prevPlayer) {
    setPrevIsOpen(isOpen);
    setPrevPlayer(player);
    if (isOpen && player) {
      setRenderedPlayer(player);
      setDragOffsetY(0);
    } else if (!isOpen) {
      setEntered(false);
    }
  }

  useEffect(() => {
    if (isOpen && player) {
      let raf2: number | null = null;
      const raf1 = requestAnimationFrame(() => {
        raf2 = requestAnimationFrame(() => {
          setEntered(true);
        });
      });
      return () => {
        cancelAnimationFrame(raf1);
        if (raf2 !== null) cancelAnimationFrame(raf2);
      };
    }

    const timer = setTimeout(() => {
      setRenderedPlayer(null);
      setDragOffsetY(0);
    }, TRANSITION_DURATION_MS);

    return () => clearTimeout(timer);
  }, [isOpen, player]);

  useEffect(() => {
    if (!isOpen) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen, onClose]);

  if (!renderedPlayer) {
    return null;
  }

  const activePlayer = player && isOpen ? player : renderedPlayer;
  const playerUsername = activePlayer.username || organizer?.username || null;
  const trimmedName = activePlayer.name.trim();
  const hasDisplayName = Boolean(trimmedName);
  const primaryTitle = hasDisplayName
    ? trimmedName
    : playerUsername
      ? `@${playerUsername}`
      : "Player";
  const secondaryHandle = hasDisplayName && playerUsername ? `@${playerUsername}` : null;

  const initials = trimmedName
    .split(" ")
    .map((n) => n[0])
    .filter(Boolean)
    .slice(0, 2)
    .join("")
    .toUpperCase();

  const hasLinkedAccount = Boolean(activePlayer.accountId && playerUsername);
  const gamesPlayed = activePlayer.ratedGamesPlayed ?? 0;
  const ratingDisplay = canViewDetails && Number.isFinite(activePlayer.rating)
    ? formatDupr(activePlayer.rating)
    : "—";
  const rankDisplay = canViewDetails && rank !== null && rank > 0 ? `#${rank}` : "—";

  const handleTouchStart = (e: React.TouchEvent) => {
    if (e.touches.length !== 1) return;
    touchStartYRef.current = e.touches[0].clientY;
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (touchStartYRef.current === null || e.touches.length !== 1) return;
    const delta = e.touches[0].clientY - touchStartYRef.current;
    if (delta > 0) {
      setDragOffsetY(delta);
    }
  };

  const handleTouchEnd = () => {
    if (touchStartYRef.current === null) return;
    const shouldClose = dragOffsetY > 80;
    touchStartYRef.current = null;
    if (shouldClose) {
      onClose();
    } else {
      setDragOffsetY(0);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Player preview for ${primaryTitle}`}
      data-testid="player-preview-sheet"
      className={`fixed inset-0 z-50 flex items-end md:items-stretch md:justify-end transition-opacity duration-200 ease-out ${
        entered ? "bg-black/60 opacity-100" : "bg-black/0 opacity-0"
      } ${!isOpen ? "pointer-events-none" : ""}`}
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div
        style={
          dragOffsetY > 0
            ? { transform: `translateY(${dragOffsetY}px)`, transition: "none" }
            : undefined
        }
        className={`w-full md:max-w-[420px] bg-[#FFFDF7] border-t-[3px] border-x-[3px] border-b-0 md:border-l-[3px] md:border-y-0 md:border-r-0 border-black rounded-t-[24px] md:rounded-none md:rounded-l-[24px] max-h-[85dvh] md:max-h-none md:h-full overflow-y-auto overscroll-contain px-5 pt-2.5 pb-[max(1.25rem,env(safe-area-inset-bottom))] md:p-6 space-y-5 will-change-transform transition-transform duration-200 ease-out ${
          entered
            ? "translate-y-0 md:translate-x-0"
            : "translate-y-full md:translate-y-0 md:translate-x-full"
        }`}
      >
        {/* Drag Handle & Close Header */}
        <div
          className="relative flex items-center justify-center pt-1 pb-2 md:pt-0 md:pb-1 touch-none select-none cursor-grab active:cursor-grabbing md:cursor-default"
          onTouchStart={handleTouchStart}
          onTouchMove={handleTouchMove}
          onTouchEnd={handleTouchEnd}
        >
          <div
            aria-hidden="true"
            className="w-12 h-1.5 rounded-full bg-neutral-300 md:hidden"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close player preview"
            data-testid="close-player-preview-button"
            className="absolute right-0 top-0 p-1.5 rounded-xl border-2 border-black bg-white text-black hover:bg-neutral-100 active:translate-x-0.5 active:translate-y-0.5 transition-all cursor-pointer"
          >
            <XIcon className="w-4 h-4" />
          </button>
        </div>

        {/* Identity Header */}
        <div className="flex items-center gap-3.5 min-w-0">
          <div className="w-14 h-14 rounded-full border-2 border-black bg-[#ccff00] flex items-center justify-center font-black text-lg text-black shrink-0 select-none">
            {initials || <UserRoundIcon className="w-6 h-6 text-black" />}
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

          {!activePlayer.accountId && canManage && (onLinkGuest || onEditGuest) && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {onLinkGuest && (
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
                  <span>Link to Existing Account</span>
                </button>
              )}
              {onEditGuest && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onEditGuest(activePlayer);
                  }}
                  data-testid="player-preview-edit-details-button"
                  className="inline-flex items-center justify-center gap-2 w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border-2 border-black bg-white hover:bg-neutral-50 text-black font-bold text-sm shadow-[2px_2px_0px_0px_#000] active:translate-x-0.5 active:translate-y-0.5 transition-all cursor-pointer"
                >
                  <PencilIcon className="w-4 h-4 shrink-0" />
                  <span>Edit Player Details</span>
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
                  <span>{isPending ? "Removing…" : "Remove from Group"}</span>
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

