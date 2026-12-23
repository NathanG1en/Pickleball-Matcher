"use client";

import Link from "next/link";
import { togglePinnedPlayer } from "@/components/players/pinned-players";
import {
  CrownIcon,
  LinkIcon,
  PencilIcon,
  PinIcon,
  PinOffIcon,
  ShareIcon,
  ShieldMinusIcon,
  ShieldPlusIcon,
  Trash2Icon,
  UserRoundIcon,
} from "@/components/ui/icons";
import type { GroupOrganizerRecord, PlayerRecord } from "@/lib/domain/types";
import { closeAllPlayerMenus, handlePlayerMenuToggle } from "./use-player-menus";

const MENU_ITEM_CLASS =
  "flex w-full min-h-[48px] items-center gap-3 rounded-xl px-3 py-2 text-left text-[15px] font-semibold text-black hover:bg-menu-hover active:bg-menu-active transition-colors duration-150 cursor-pointer select-none";
const DISABLABLE = " disabled:cursor-not-allowed disabled:opacity-50";
const ICON_CLASS = "w-[18px] h-[18px] shrink-0 text-black stroke-2";

function MenuSeparator() {
  return <div className="my-1 border-t border-neutral-300" role="separator" />;
}

export interface RosterPlayerMenuActions {
  readonly pendingPlayerId: string | null;
  readonly onShareGuest: (player: PlayerRecord) => void;
  readonly onEditGuest: (player: PlayerRecord) => void;
  readonly onLinkGuest: (player: PlayerRecord) => void;
  readonly onRemoveOrganizer: (playerId: string) => void;
  readonly onTransferHost: (player: PlayerRecord) => void;
  readonly onMakeOrganizer: (playerId: string) => void;
  readonly onRemovePlayer: (player: PlayerRecord) => void;
}

/** The ··· menu on a roster row, for a host or organizer. */
export function RosterPlayerMenu({
  player,
  organizer,
  playerUsername,
  isPinned,
  groupId,
  isHost,
  actions,
}: {
  player: PlayerRecord;
  organizer: GroupOrganizerRecord | undefined;
  playerUsername: string | undefined | null;
  isPinned: boolean;
  groupId: string;
  isHost: boolean;
  actions: RosterPlayerMenuActions;
}) {
  const isPending = actions.pendingPlayerId === player.id;
  return (
    <details
      className="relative open:z-40"
      data-player-menu
      onToggle={handlePlayerMenuToggle}
      onClick={(e) => e.stopPropagation()}
    >
      <summary
        aria-label={`Options for ${player.name}`}
        className="relative w-8 h-8 flex items-center justify-center rounded-lg border-2 border-black bg-white text-black text-sm font-black leading-none shadow-[1.5px_1.5px_0px_0px_#000] hover:bg-accent active:translate-x-0.5 active:translate-y-0.5 active:shadow-none transition-[transform,background-color,box-shadow,border-color,color,opacity] cursor-pointer list-none select-none shrink-0 touch-manipulation before:absolute before:-inset-1.5 before:content-['']"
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
            closeAllPlayerMenus();
            togglePinnedPlayer(groupId, player.id);
          }}
          className={MENU_ITEM_CLASS}
        >
          {isPinned ? (
            <PinOffIcon className={ICON_CLASS} />
          ) : (
            <PinIcon className={ICON_CLASS} filled={false} />
          )}
          <span>{isPinned ? "Unpin player" : "Pin player"}</span>
        </button>

        {playerUsername && (
          <Link
            href={`/players/${encodeURIComponent(playerUsername)}`}
            role="menuitem"
            onClick={closeAllPlayerMenus}
            className={MENU_ITEM_CLASS}
          >
            <UserRoundIcon className={ICON_CLASS} />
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
                  onClick={closeAllPlayerMenus}
                  className={MENU_ITEM_CLASS}
                >
                  <UserRoundIcon className={ICON_CLASS} />
                  <span>View profile</span>
                </Link>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    closeAllPlayerMenus();
                    actions.onShareGuest(player);
                  }}
                  className={MENU_ITEM_CLASS}
                >
                  <ShareIcon className={ICON_CLASS} />
                  <span>Share profile</span>
                </button>
                <MenuSeparator />
              </>
            )}
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                closeAllPlayerMenus();
                actions.onEditGuest(player);
              }}
              className={MENU_ITEM_CLASS}
            >
              <PencilIcon className={ICON_CLASS} />
              <span>Edit guest</span>
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                closeAllPlayerMenus();
                actions.onLinkGuest(player);
              }}
              className={MENU_ITEM_CLASS}
            >
              <LinkIcon className={ICON_CLASS} />
              <span>Link/merge account</span>
            </button>
          </>
        )}

        {/* Section 2: Group Management */}
        {!organizer?.isHost && isHost && (organizer || player.accountId) && (
          <>
            <MenuSeparator />
            {organizer ? (
              <>
                <button
                  type="button"
                  role="menuitem"
                  disabled={isPending}
                  onClick={() => actions.onRemoveOrganizer(player.id)}
                  className={MENU_ITEM_CLASS + DISABLABLE}
                >
                  <ShieldMinusIcon className={ICON_CLASS} />
                  <span>{isPending ? "Removing…" : "Remove organizer"}</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  disabled={isPending}
                  onClick={() => {
                    closeAllPlayerMenus();
                    actions.onTransferHost(player);
                  }}
                  className={MENU_ITEM_CLASS + DISABLABLE}
                >
                  <CrownIcon className={ICON_CLASS} />
                  <span>Transfer host</span>
                </button>
              </>
            ) : player.accountId ? (
              <button
                type="button"
                role="menuitem"
                disabled={isPending}
                onClick={() => actions.onMakeOrganizer(player.id)}
                className={MENU_ITEM_CLASS + DISABLABLE}
              >
                <ShieldPlusIcon className={ICON_CLASS} />
                <span>{isPending ? "Adding…" : "Make a group organizer"}</span>
              </button>
            ) : null}
          </>
        )}

        {/* Section 3: Destructive Actions */}
        {!organizer?.isHost && (!organizer || isHost) && (
          <>
            <MenuSeparator />
            <button
              type="button"
              role="menuitem"
              disabled={isPending}
              onClick={() => {
                closeAllPlayerMenus();
                actions.onRemovePlayer(player);
              }}
              className="flex w-full min-h-[48px] items-center gap-3 rounded-xl px-3 py-2 text-left text-[15px] font-semibold text-danger-text hover:bg-menu-hover active:bg-menu-active transition-colors duration-150 cursor-pointer select-none disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Trash2Icon className="w-[18px] h-[18px] shrink-0 text-danger-text stroke-2" />
              <span>{isPending ? "Removing…" : "Remove player"}</span>
            </button>
          </>
        )}
      </div>
    </details>
  );
}
