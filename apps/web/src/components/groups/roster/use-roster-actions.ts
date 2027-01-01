"use client";

import { useState } from "react";
import {
  addGroupOrganizerAction,
  addGroupPlayerByUsernameAction,
  removeGroupOrganizerAction,
  removeGroupPlayerAction,
  transferGroupHostAction,
} from "@/app/actions/group-organizers";
import {
  addPlayerByAccountIdAction,
  addGuestAccountToGroupAction,
  createPlayerAction,
  type SearchPlayerResult,
} from "@/app/actions/players";
import type { AddGuestInput, AddPlayerResult } from "@/components/players/add-player-sheet";
import { checkSessionAndRedirectIfSignedOut } from "@/lib/auth/client-session-guard";
import type { PlayerRecord, SharedGroupGuestSummary } from "@/lib/domain/types";
import { createIdempotencyKey } from "@/lib/utils/idempotency";
import { closeAllPlayerMenus } from "./use-player-menus";

export interface RosterActionsOptions {
  readonly groupId: string;
  readonly groupName: string;
  readonly refresh: () => void;
  /** Roster feedback is shown once, in the toast. */
  readonly notify: (message: string) => void;
}

const signedOut = async (error: string | undefined) =>
  error === "Not authorized" && (await checkSessionAndRedirectIfSignedOut());

/** Adding players, the organizer role, removing players and transferring host, from the roster (#291). */
export function useRosterActions({ groupId, groupName, refresh, notify }: RosterActionsOptions) {
  const [pendingPlayerId, setPendingPlayerId] = useState<string | null>(null);
  const [transferTarget, setTransferTarget] = useState<PlayerRecord | null>(null);
  const [transferPending, setTransferPending] = useState(false);
  const [transferError, setTransferError] = useState<string | null>(null);

  const addAccount = async (account: SearchPlayerResult): Promise<AddPlayerResult> => {
    try {
      const res = await addPlayerByAccountIdAction({ groupId, accountId: account.accountId });
      if (res.ok) {
        notify(res.data?.name ? `Added ${res.data.name} to the roster.` : "Player added to the roster.");
        refresh();
        return { ok: true };
      }
      if (await signedOut(res.error)) {
        return { ok: false, error: "Not authorized" };
      }
      return { ok: false, error: res.error ?? "Failed to add player." };
    } catch {
      return { ok: false, error: "Failed to add player." };
    }
  };

  const addSharedGuest = async (guest: SharedGroupGuestSummary): Promise<AddPlayerResult> => {
    const res = await addGuestAccountToGroupAction({
      groupId,
      guestAccountId: guest.guestAccountId,
    });
    if (!res.ok) return { ok: false, error: res.error };
    notify(`Added ${guest.name} to the roster.`);
    refresh();
    return { ok: true };
  };

  const addByUsername = async (cleanUsername: string): Promise<AddPlayerResult> => {
    const result = await addGroupPlayerByUsernameAction({ groupId, username: cleanUsername });
    if (result.ok) {
      notify("Player added to the roster.");
      refresh();
      return { ok: true };
    }
    if (await signedOut(result.error)) {
      return { ok: false, error: "Not authorized" };
    }
    return { ok: false, error: result.error ?? "Unable to find that player." };
  };

  const addGuest = async (input: AddGuestInput): Promise<AddPlayerResult> => {
    try {
      const res = await createPlayerAction({
        groupId,
        name: input.name,
        gender: input.gender,
        initialRating: input.rating,
        idempotencyKey: createIdempotencyKey("guest_add"),
      });
      if (res.ok) {
        notify(`Guest player "${input.name}" added to the roster.`);
        refresh();
        return { ok: true };
      }
      if (await signedOut(res.error)) {
        return { ok: false, error: "Not authorized" };
      }
      return { ok: false, error: res.error ?? "Failed to add guest player." };
    } catch {
      return { ok: false, error: "Failed to add guest player." };
    }
  };

  /** Runs a change to one player's place in the group, with that player's row pending meanwhile. */
  const changePlayer = async (
    playerId: string,
    run: () => Promise<{ ok: boolean; error?: string }>,
    successMessage: string,
    failureMessage: string,
  ) => {
    closeAllPlayerMenus();
    setPendingPlayerId(playerId);
    const result = await run();
    if (!result.ok && (await signedOut(result.error))) {
      setPendingPlayerId(null);
      return;
    }
    notify(result.ok ? successMessage : result.error ?? failureMessage);
    if (result.ok) refresh();
    setPendingPlayerId(null);
  };

  const transferHost = async (confirmationName: string) => {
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
        notify(`Host privileges transferred to ${transferTarget.name}.`);
        setTransferTarget(null);
        refresh();
      } else {
        if (await signedOut(res.error)) return;
        setTransferError(res.error ?? "Failed to transfer host privileges.");
      }
    } catch {
      setTransferError("Failed to transfer host privileges.");
    } finally {
      setTransferPending(false);
    }
  };

  return {
    pendingPlayerId,
    addAccount,
    addSharedGuest,
    addByUsername,
    addGuest,
    makeOrganizer: (playerId: string) =>
      changePlayer(playerId, () => addGroupOrganizerAction({ groupId, playerId }), "Player is now a group organizer.", "Unable to add organizer."),
    removeOrganizer: (playerId: string) =>
      changePlayer(playerId, () => removeGroupOrganizerAction({ groupId, playerId }), "Player is no longer a group organizer.", "Unable to remove organizer."),
    removePlayer: (playerId: string) =>
      changePlayer(playerId, () => removeGroupPlayerAction({ groupId, playerId }), "Player removed from the group.", "Unable to remove player."),
    transfer: {
      target: transferTarget,
      pending: transferPending,
      error: transferError,
      start: (player: PlayerRecord) => {
        setTransferError(null);
        setTransferTarget(player);
      },
      cancel: () => {
        setTransferTarget(null);
        setTransferError(null);
      },
      clearError: () => setTransferError(null),
      confirm: transferHost,
    },
  };
}

export type RosterActions = ReturnType<typeof useRosterActions>;
