"use client";

import { useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import type { SearchPlayerResult } from "@/app/actions/players";
import type { GroupOrganizerRecord, PlayerRecord } from "@/lib/domain/types";
import { LinkGuestModal } from "./link-guest-modal";
import { EditGuestModal } from "./edit-guest-modal";
import { ConfirmGroupNameModal } from "./confirm-group-name-modal";
import { ShareGuestModal } from "@/components/players/share-guest-modal";
import { AddPlayerSheet } from "@/components/players/add-player-sheet";
import { ImportPlayersSheet } from "./import-players-sheet";
import { usePlayerPreview } from "./player-preview-provider";
import { ConfirmDialog, Toast } from "@/components/ui";
import { useTimedToast } from "@/components/ui/use-timed-toast";
import { ChevronDownIcon, ImportIcon, UserPlusIcon } from "@/components/ui/icons";
import { usePinnedPlayerIds } from "@/components/players/pinned-players";
import { RosterToolbar } from "./roster/roster-toolbar";
import { RosterPlayerRow, RosterRoleLegend } from "./roster/roster-player-row";
import { useRosterView } from "./roster/use-roster-view";
import { useRosterActions } from "./roster/use-roster-actions";
import { useClosePlayerMenusOnOutsideClick } from "./roster/use-player-menus";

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
  const canManage = isHost || isOrganizer;
  const [linkingPlayer, setLinkingPlayer] = useState<PlayerRecord | null>(null);
  const [editingGuest, setEditingGuest] = useState<PlayerRecord | null>(null);
  const [sharingGuest, setSharingGuest] = useState<PlayerRecord | null>(null);
  const [guestToRemove, setGuestToRemove] = useState<PlayerRecord | null>(null);

  const pinnedPlayerIds = usePinnedPlayerIds(groupId, players);
  const view = useRosterView({ players, organizers, pinnedPlayerIds, currentAccountId, isGroupMember });

  const mounted = useSyncExternalStore(() => () => {}, () => true, () => false);

  const [isAddModalOpen, setIsAddModalOpen] = useState(
    Boolean(initialAddMode === "guest" || initialSearchUsername || initialSearchResults.length > 0),
  );
  const [isImportModalOpen, setIsImportModalOpen] = useState(initialImportOpen);

  // Roster feedback is shown once, in the toast. It used to be shown again in an
  // inline status line, so every message appeared (and was announced) twice.
  const toast = useTimedToast();
  const refresh = () => router.refresh();
  const actions = useRosterActions({ groupId, groupName, refresh, notify: toast.show });

  useClosePlayerMenusOnOutsideClick();

  return (
    <div className="space-y-4 min-w-0 w-full">
      {toast.message && (
        <Toast role="status" onDismiss={toast.dismiss}>
          <span>{toast.message}</span>
        </Toast>
      )}

      {/* Add Player / Guest Bottom Sheet */}
      {canManage && (
        <AddPlayerSheet
          isOpen={isAddModalOpen}
          onClose={() => setIsAddModalOpen(false)}
          groupId={groupId}
          mode="roster"
          initialAddMode={initialAddMode}
          initialSearchUsername={initialSearchUsername}
          initialSearchResults={initialSearchResults}
          onAddAccount={actions.addAccount}
          onAddSharedGuest={actions.addSharedGuest}
          onAddGuest={actions.addGuest}
          onAddByUsername={actions.addByUsername}
        />
      )}

      {/* Import Players Bottom Sheet */}
      {canManage && (
        <ImportPlayersSheet
          isOpen={isImportModalOpen}
          onClose={() => setIsImportModalOpen(false)}
          groupId={groupId}
          existingPlayers={players}
          onImported={(_added, summaryMessage) => {
            setIsImportModalOpen(false);
            toast.show(summaryMessage);
            refresh();
          }}
        />
      )}

      {/* Roster Directory Section */}
      <section
        aria-label="Group roster"
        className="space-y-3 rounded-2xl border-2 border-black bg-roster-card p-4 min-w-0"
      >
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-display text-xl font-black uppercase text-black">Roster ({players.length})</h2>
          {canManage && (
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
          {players.length > 0 && <RosterToolbar view={view} playerCount={players.length} />}

          {players.length === 0 ? (
            <p className="rounded-lg border border-black bg-surface px-3 py-3 text-sm font-bold text-neutral-700">No players on the roster yet.</p>
          ) : view.filteredAndSortedPlayers.length === 0 ? (
            <div className="rounded-xl border-2 border-black bg-surface p-4 text-center space-y-2">
              <p className="text-xs font-bold text-neutral-600">
                No players found matching your search or filters.
              </p>
              <button
                type="button"
                onClick={view.resetFilters}
                className="text-sm font-bold underline hover:text-black cursor-pointer"
              >
                Reset Filters
              </button>
            </div>
          ) : (
            <>
              <RosterRoleLegend />
              <ul className="divide-y-2 divide-neutral-200 rounded-xl bg-surface" data-testid="roster-players-list" aria-label="Roster players">
                {view.visiblePlayers.map((player) => (
                  <RosterPlayerRow
                    key={player.id}
                    player={player}
                    organizers={organizers}
                    isPinned={pinnedPlayerIds.has(player.id)}
                    showRating={view.canViewPlayerDetails(player)}
                    groupId={groupId}
                    isHost={isHost}
                    canManage={canManage}
                    playerPreview={playerPreview}
                    menuActions={{
                      pendingPlayerId: actions.pendingPlayerId,
                      onShareGuest: (p) => {
                        if (p.guestShareToken) setSharingGuest(p);
                      },
                      onEditGuest: setEditingGuest,
                      onLinkGuest: setLinkingPlayer,
                      onRemoveOrganizer: (id) => void actions.removeOrganizer(id),
                      onTransferHost: actions.transfer.start,
                      onMakeOrganizer: (id) => void actions.makeOrganizer(id),
                      onRemovePlayer: setGuestToRemove,
                    }}
                  />
                ))}
              </ul>
              {!view.isNarrowed && view.filteredAndSortedPlayers.length > 5 && (
                <button
                  type="button"
                  onClick={view.toggleExpanded}
                  data-testid="toggle-roster-expand-button"
                  className="w-full flex items-center justify-center gap-1.5 py-2.5 px-4 rounded-xl border-2 border-black bg-white hover:bg-neutral-50 text-xs sm:text-sm font-black text-black shadow-[2px_2px_0px_0px_#000] active:translate-x-0.5 active:translate-y-0.5 transition-[transform,background-color,box-shadow,border-color,color,opacity] cursor-pointer"
                >
                  <span>
                    {view.isRosterExpanded
                      ? "Show fewer"
                      : `View all ${view.filteredAndSortedPlayers.length} players`}
                  </span>
                  <ChevronDownIcon
                    className={`w-4 h-4 text-black transition-transform duration-200 ${
                      view.isRosterExpanded ? "rotate-180" : "rotate-0"
                    }`}
                  />
                </button>
              )}
            </>
          )}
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
              toast.show(`Successfully linked ${linkingPlayer.name} to ${linkedAccountName}.`);
              setLinkingPlayer(null);
              refresh();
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
              toast.show(`Guest "${updatedName}" updated${updatedGender ? ` (${updatedGender})` : ""}.`);
              setEditingGuest(null);
              refresh();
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
          isOpen={Boolean(actions.transfer.target)}
          onClose={actions.transfer.cancel}
          onConfirm={actions.transfer.confirm}
          title="Transfer Host"
          description="You are about to transfer host privileges. Are you sure? Enter in the name of the group to continue."
          groupName={groupName}
          confirmButtonText="Transfer Host"
          pendingButtonText="Transferring…"
          confirmVariant="danger"
          error={actions.transfer.error}
          isPending={actions.transfer.pending}
          onClearError={actions.transfer.clearError}
        />
        <ConfirmDialog
          isOpen={Boolean(guestToRemove)}
          onClose={() => setGuestToRemove(null)}
          onConfirm={async () => {
            if (guestToRemove) {
              const id = guestToRemove.id;
              setGuestToRemove(null);
              await actions.removePlayer(id);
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
          disabled={actions.pendingPlayerId !== null}
          confirmDataTestId="confirm-remove-guest-button"
        />
      </section>
    </div>
  );
}
