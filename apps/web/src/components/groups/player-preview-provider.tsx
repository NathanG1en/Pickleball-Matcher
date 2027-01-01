"use client";

import React, { createContext, useCallback, useContext, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import type { GroupOrganizerRecord, PlayerRecord } from "@/lib/domain/types";
import { getGroupLeaderboardRankMap } from "@/lib/domain/leaderboard";
import { removeGroupPlayerAction } from "@/app/actions/group-organizers";
import { usePinnedPlayerIds, togglePinnedPlayer } from "@/components/players/pinned-players";
import { ConfirmDialog, Toast } from "@/components/ui";
import { LinkGuestModal } from "./link-guest-modal";
import { EditGuestModal } from "./edit-guest-modal";
import { ShareGuestModal } from "@/components/players/share-guest-modal";
import {
  PlayerPreviewSheet,
  canViewGroupPlayerDetails,
} from "./player-preview-sheet";

interface PlayerPreviewContextValue {
  openPlayerPreview: (player: PlayerRecord) => void;
}

const PlayerPreviewContext = createContext<PlayerPreviewContextValue | null>(null);

export function usePlayerPreview(): PlayerPreviewContextValue | null {
  return useContext(PlayerPreviewContext);
}

export function PlayerPreviewProvider({
  groupId,
  players,
  organizers,
  isHost,
  isOrganizer,
  currentAccountId,
  isGroupMember = true,
  children,
}: {
  groupId: string;
  players: readonly PlayerRecord[];
  organizers: readonly GroupOrganizerRecord[];
  isHost: boolean;
  isOrganizer: boolean;
  currentAccountId?: string | null;
  isGroupMember?: boolean;
  children: React.ReactNode;
}) {
  const router = useRouter();
  const canManage = isHost || isOrganizer;
  const pinnedPlayerIds = usePinnedPlayerIds(groupId, players);

  const [selectedPlayer, setSelectedPlayer] = useState<PlayerRecord | null>(null);
  const [linkingPlayer, setLinkingPlayer] = useState<PlayerRecord | null>(null);
  const [sharingGuest, setSharingGuest] = useState<PlayerRecord | null>(null);
  const [editingGuest, setEditingGuest] = useState<PlayerRecord | null>(null);
  const [guestToRemove, setGuestToRemove] = useState<PlayerRecord | null>(null);
  const [pendingPlayerId, setPendingPlayerId] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const rankByPlayerId = useMemo(() => getGroupLeaderboardRankMap(players), [players]);

  const openPlayerPreview = useCallback((player: PlayerRecord) => {
    setSelectedPlayer(player);
  }, []);

  const closePlayerPreview = useCallback(() => {
    setSelectedPlayer(null);
  }, []);

  const removePlayer = useCallback(
    async (playerId: string) => {
      setPendingPlayerId(playerId);
      try {
        const result = await removeGroupPlayerAction({
          groupId,
          playerId,
        });
        if (!result.ok) {
          setStatusMessage(result.error ?? "Could not remove player right now.");
          return;
        }
        setStatusMessage("Player removed from group.");
        router.refresh();
      } catch {
        setStatusMessage("Could not remove player right now.");
      } finally {
        setPendingPlayerId(null);
      }
    },
    [groupId, router],
  );

  const contextValue = useMemo(
    () => ({ openPlayerPreview }),
    [openPlayerPreview],
  );

  const selectedOrganizer = selectedPlayer?.accountId
    ? organizers.find((o) => o.accountId === selectedPlayer.accountId) ?? null
    : null;

  const canRemoveSelected = Boolean(
    selectedPlayer &&
      canManage &&
      !selectedOrganizer?.isHost &&
      (!selectedOrganizer || isHost),
  );

  return (
    <PlayerPreviewContext.Provider value={contextValue}>
      {children}

      {statusMessage && (
        <Toast
          role="status"
          onDismiss={() => setStatusMessage(null)}
        >
          <span>{statusMessage}</span>
        </Toast>
      )}

      <PlayerPreviewSheet
        isOpen={Boolean(selectedPlayer)}
        onClose={closePlayerPreview}
        player={selectedPlayer}
        rank={selectedPlayer ? rankByPlayerId.get(selectedPlayer.id) ?? null : null}
        organizer={selectedOrganizer}
        canViewDetails={
          selectedPlayer
            ? canViewGroupPlayerDetails(selectedPlayer, currentAccountId, isGroupMember)
            : true
        }
        isPinned={selectedPlayer ? pinnedPlayerIds.has(selectedPlayer.id) : false}
        canManage={canManage}
        canRemove={canRemoveSelected}
        isPending={Boolean(selectedPlayer && pendingPlayerId === selectedPlayer.id)}
        onTogglePin={
          canManage
            ? (playerId) => togglePinnedPlayer(groupId, playerId)
            : undefined
        }
        onLinkGuest={canManage ? (player) => setLinkingPlayer(player) : undefined}
        onShareGuest={(player) => setSharingGuest(player)}
        onEditGuest={canManage ? (player) => setEditingGuest(player) : undefined}
        onRemovePlayer={
          canRemoveSelected
            ? (player) => {
                if (!player.accountId) {
                  setGuestToRemove(player);
                } else {
                  void removePlayer(player.id);
                }
              }
            : undefined
        }
      />

      {linkingPlayer && (
        <LinkGuestModal
          key={linkingPlayer.id}
          isOpen={true}
          onClose={() => setLinkingPlayer(null)}
          guestPlayer={linkingPlayer}
          groupId={groupId}
          allPlayers={players}
          onLinked={(linkedAccountName) => {
            setStatusMessage(`Successfully linked ${linkingPlayer.name} to ${linkedAccountName}.`);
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
            setStatusMessage(`Guest "${updatedName}" updated${updatedGender ? ` (${updatedGender})` : ""}.`);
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
        title="Remove Guest"
        description={
          guestToRemove
            ? `Are you sure you want to remove "${guestToRemove.name}"? They have played ${guestToRemove.ratedGamesPlayed ?? 0} ${(guestToRemove.ratedGamesPlayed ?? 0) === 1 ? "game" : "games"}.`
            : ""
        }
        confirmText="Remove"
        cancelText="Cancel"
        confirmVariant="danger"
        disabled={pendingPlayerId !== null}
        confirmDataTestId="confirm-remove-guest-button"
      />
    </PlayerPreviewContext.Provider>
  );
}
