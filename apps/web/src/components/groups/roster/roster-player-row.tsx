"use client";

import Link from "next/link";
import { AvatarContent } from "@/components/players/avatar-content";
import { ChevronRightIcon, CrownIcon, PinIcon, StarIcon } from "@/components/ui/icons";
import { getAvatarBgClass } from "@/lib/domain/avatar";
import { formatDupr } from "@/lib/domain/rating-display";
import type { GroupOrganizerRecord, PlayerRecord } from "@/lib/domain/types";
import type { usePlayerPreview } from "../player-preview-provider";
import { RosterPlayerMenu, type RosterPlayerMenuActions } from "./roster-player-menu";

/** The Host and Organizer badge key above the roster list. */
export function RosterRoleLegend() {
  return (
    <div
      className="flex items-center gap-3.5 px-1 text-xs font-bold text-neutral-800"
      data-testid="roster-role-legend"
    >
      <span className="inline-flex items-center gap-1.5">
        <span
          aria-hidden="true"
          className="w-[15px] h-[15px] rounded-full border-[1.5px] border-black bg-host-badge flex items-center justify-center shrink-0"
        >
          <CrownIcon className="w-2.5 h-2.5 text-black" />
        </span>
        <span>Host</span>
      </span>
      <span className="inline-flex items-center gap-1.5">
        <span
          aria-hidden="true"
          className="w-[15px] h-[15px] rounded-full border-[1.5px] border-black bg-organizer-badge flex items-center justify-center shrink-0"
        >
          <StarIcon className="w-2.5 h-2.5 text-white" filled />
        </span>
        <span>Organizer</span>
      </span>
    </div>
  );
}

/** One roster row: avatar with pin and role badges, name and rating, and the options menu. */
export function RosterPlayerRow({
  player,
  organizers,
  isPinned,
  showRating,
  groupId,
  isHost,
  canManage,
  playerPreview,
  menuActions,
}: {
  player: PlayerRecord;
  organizers: readonly GroupOrganizerRecord[];
  isPinned: boolean;
  showRating: boolean;
  groupId: string;
  isHost: boolean;
  /** A host or organizer, who gets the options menu instead of a profile link. */
  canManage: boolean;
  playerPreview: ReturnType<typeof usePlayerPreview>;
  menuActions: RosterPlayerMenuActions;
}) {
  const organizer = player.accountId ? organizers.find(({ accountId }) => accountId === player.accountId) : undefined;
  const playerUsername = player.username || organizer?.username;
  const displayName = player.name.trim();
  const hasDisplayName = Boolean(displayName);
  const avatarColor = getAvatarBgClass(player.name, player.avatarColor);
  const rowBgClass = organizer
    ? organizer.isHost
      ? "bg-host-row [@media(hover:hover)]:hover:bg-roster-card/80 active:bg-roster-card/80"
      : "bg-organizer-row [@media(hover:hover)]:hover:bg-organizer-row-hover/70 active:bg-organizer-row-hover/70"
    : "[@media(hover:hover)]:hover:bg-neutral-100/60 active:bg-neutral-100/80";
  return (
    <li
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
              className="absolute -top-[3px] -right-[3px] w-[15px] h-[15px] rounded-full border-[1.5px] border-black bg-accent flex items-center justify-center"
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
                organizer.isHost ? "bg-host-badge" : "bg-organizer-badge"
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
              playerPreview ? (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    playerPreview.openPlayerPreview(player);
                  }}
                  className="truncate max-w-full text-left font-black text-black hover:underline cursor-pointer rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-black"
                >
                  {displayName}
                </button>
              ) : (
                displayName
              )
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
        {canManage ? (
          <RosterPlayerMenu
            player={player}
            organizer={organizer}
            playerUsername={playerUsername}
            isPinned={isPinned}
            groupId={groupId}
            isHost={isHost}
            actions={menuActions}
          />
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
}
