"use client";

import type { AddGuestInput, AddPlayerResult } from "@/components/players/add-player-sheet";
import { addPlayerByAccountIdAction, addGuestAccountToGroupAction, type SearchPlayerResult } from "@/app/actions/players";
import {
  addOpenPlayGuestAction,
  addOpenPlayPlayerAction,
  joinOpenPlaySessionAction,
  removeOpenPlayPlayerAction,
} from "@/app/actions/open-play";
import type { PlayerRecord, SharedGroupGuestSummary } from "@/lib/domain/types";
import type { OpenPlayRoster } from "./use-open-play-roster";

/**
 * Who is checked in to open play (#291): joining, checking players and guests in from the add
 * sheet, and leaving or removing a player. Each change shows here at once and then syncs.
 */
export function useOpenPlayCheckIns({
  groupId,
  sessionId,
  viewerPlayerId,
  roster,
  setError,
  setIsJoining,
  showToast,
  showGuestAdded,
  removeFromGameForm,
  triggerSync,
}: {
  groupId: string;
  sessionId: string;
  viewerPlayerId: string | null;
  roster: OpenPlayRoster;
  setError: (message: string | null) => void;
  setIsJoining: (joining: boolean) => void;
  showToast: (message: string) => void;
  showGuestAdded: (name: string) => void;
  removeFromGameForm: (playerId: string) => void;
  triggerSync: () => void;
}) {
  const join = async () => {
    setIsJoining(true);
    setError(null);
    try {
      const res = await joinOpenPlaySessionAction({ groupId, sessionId });
      if (res.ok) {
        if (viewerPlayerId) roster.markCheckedIn(viewerPlayerId);
        showToast("You joined Open Play!");
        triggerSync();
      } else {
        setError(res.error ?? "Failed to join session.");
      }
    } catch {
      setError("An unexpected error occurred while joining.");
    } finally {
      setIsJoining(false);
    }
  };

  const checkInPlayer = async (playerId: string): Promise<AddPlayerResult> => {
    setError(null);
    try {
      const res = await addOpenPlayPlayerAction({ groupId, sessionId, playerId });
      if (!res.ok) return { ok: false, error: res.error ?? "Failed to add player." };
      roster.markCheckedIn(playerId);
      triggerSync();
      return { ok: true };
    } catch {
      return { ok: false, error: "An unexpected error occurred while adding player." };
    }
  };

  const addRosterPlayer = async (player: PlayerRecord): Promise<AddPlayerResult> => {
    const res = await checkInPlayer(player.id);
    if (res.ok) showToast(`Added ${player.name} to session!`);
    return res;
  };

  const checkInNewMember = async (player: PlayerRecord): Promise<AddPlayerResult> => {
    roster.addPlayer(player);
    const res = await checkInPlayer(player.id);
    if (res.ok) showToast(`Added ${player.name} to session!`);
    return res;
  };

  const addAccount = async (account: SearchPlayerResult): Promise<AddPlayerResult> => {
    const res = await addPlayerByAccountIdAction({ groupId, accountId: account.accountId });
    if (!res.ok) return { ok: false, error: res.error ?? "Failed to add player." };
    return checkInNewMember(res.data);
  };

  const addSharedGuest = async (guest: SharedGroupGuestSummary): Promise<AddPlayerResult> => {
    const res = await addGuestAccountToGroupAction({ groupId, guestAccountId: guest.guestAccountId });
    if (!res.ok) return { ok: false, error: res.error ?? "Failed to add guest." };
    return checkInNewMember(res.data);
  };

  const addGuest = async (input: AddGuestInput): Promise<AddPlayerResult> => {
    setError(null);
    try {
      const res = await addOpenPlayGuestAction({
        groupId,
        sessionId,
        guestName: input.name,
        gender: input.gender,
        initialRating: input.rating,
      });
      if (!res.ok) return { ok: false, error: res.error ?? "Failed to add guest." };
      const guestPlayer = res.data;
      roster.addPlayer(guestPlayer);
      roster.markCheckedIn(guestPlayer.id);
      triggerSync();
      showGuestAdded(guestPlayer.name);
      return { ok: true };
    } catch {
      return { ok: false, error: "An unexpected error occurred while adding guest." };
    }
  };

  const removePlayer = async (playerId: string) => {
    setError(null);
    removeFromGameForm(playerId);
    try {
      const res = await removeOpenPlayPlayerAction({ groupId, sessionId, playerId });
      if (res.ok) {
        roster.markLeft(playerId, new Date());
        showToast(playerId === viewerPlayerId ? "You left the session." : "Player removed from session.");
        triggerSync();
      } else {
        setError(res.error ?? "Failed to remove player.");
      }
    } catch {
      setError("An unexpected error occurred.");
    }
  };

  return { join, addRosterPlayer, addAccount, addSharedGuest, addGuest, removePlayer };
}
