import { useState } from "react";

import type { PlayerCandidatesResponse } from "@relly/api-client";
import { duprToElo, type PlayerRecord } from "@relly/core";
import { useAuth } from "@/lib/auth-context";
import { requestError, type SessionCache, type SessionSnapshot } from "../session-data";

export type AddResult = { readonly ok: true } | { readonly ok: false; readonly error: string };
export type AccountCandidate = PlayerCandidatesResponse["accounts"][number];
export type GuestCandidate = PlayerCandidatesResponse["guests"][number];
export interface NewGuest {
  readonly name: string;
  readonly gender: "male" | "female";
  /** On the 2.0 to 6.0 scale the form shows. */
  readonly rating: number;
}

const checkedIn = (data: SessionSnapshot, playerId: string): SessionSnapshot => ({
  ...data,
  attendance: [
    ...data.attendance.filter((record) => record.playerId !== playerId),
    { sessionId: data.session.id, playerId, joinedRound: 1, leftRound: null },
  ],
});

/** Joining open play, checking players and guests in, and leaving or removing someone. */
export function useCheckIns({
  groupId,
  sessionId,
  viewerPlayerId,
  cache,
  setError,
  showToast,
  onRemoved,
}: {
  readonly groupId: string;
  readonly sessionId: string;
  readonly viewerPlayerId: string | null;
  readonly cache: SessionCache;
  readonly setError: (message: string | null) => void;
  readonly showToast: (message: string, duration?: number) => void;
  /** Takes the player out of the game form. */
  readonly onRemoved: (playerId: string) => void;
}) {
  const { api } = useAuth();
  const [isJoining, setIsJoining] = useState(false);

  async function join() {
    if (isJoining) return;
    setIsJoining(true);
    setError(null);
    try {
      await api.openPlay.join(groupId, sessionId);
      if (viewerPlayerId) await cache.patch((data) => checkedIn(data, viewerPlayerId));
      showToast("You joined Open Play!");
      void cache.refresh();
    } catch (error) {
      setError(requestError(error, "Failed to join session."));
    } finally {
      setIsJoining(false);
    }
  }

  async function add(action: () => Promise<void>, fallback: string): Promise<AddResult> {
    setError(null);
    try {
      await action();
      return { ok: true };
    } catch (error) {
      return { ok: false, error: requestError(error, fallback) };
    }
  }

  async function checkIn(playerId: string, name: string) {
    await api.openPlay.addPlayer(groupId, sessionId, { playerId });
    await cache.patch((data) => checkedIn(data, playerId));
    showToast(`Added ${name} to session!`);
    void cache.refresh();
  }

  return {
    isJoining,
    join,
    addMember: (player: PlayerRecord) => add(() => checkIn(player.id, player.name), "Failed to add player."),
    addAccount: (account: AccountCandidate) =>
      add(async () => {
        const { player } = await api.groups.addAccount(groupId, account.accountId);
        await checkIn(player.id, player.name);
      }, "Failed to add player."),
    addSharedGuest: (guest: GuestCandidate) =>
      add(async () => {
        const { player } = await api.groups.addGuestProfile(groupId, guest.guestAccountId);
        await checkIn(player.id, player.name);
      }, "Failed to add guest."),
    addGuest: (guest: NewGuest) =>
      add(async () => {
        const { guest: created } = await api.openPlay.addGuest(groupId, sessionId, {
          name: guest.name,
          gender: guest.gender,
          initialRating: duprToElo(guest.rating),
        });
        await cache.patch((data) =>
          checkedIn({ ...data, players: [...data.players.filter((p) => p.id !== created.id), created] }, created.id),
        );
        showToast(`Added "${created.name}" to the roster.`, 10_000);
        void cache.refresh();
      }, "Failed to add guest."),
    remove: async (playerId: string) => {
      setError(null);
      onRemoved(playerId);
      try {
        await api.openPlay.removePlayer(groupId, sessionId, playerId);
        await cache.patch((data) => ({
          ...data,
          attendance: data.attendance.map((record) =>
            record.playerId === playerId ? { ...record, leftRound: 1, leftAt: new Date() } : record,
          ),
        }));
        showToast(playerId === viewerPlayerId ? "You left the session." : "Player removed from session.");
        void cache.refresh();
      } catch (error) {
        setError(requestError(error, "Failed to remove player."));
      }
    },
  };
}

export type CheckIns = ReturnType<typeof useCheckIns>;
