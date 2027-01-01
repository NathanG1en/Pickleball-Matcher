"use client";

import { useState, type Dispatch, type FormEvent, type SetStateAction } from "react";
import { createPlayerAction } from "@/app/actions/players";
import type { PlayerRecord } from "@/lib/domain/types";
type Gender = "male" | "female";

export async function createTournamentGuestPlayer({
  groupId,
  name,
  gender,
  initialRating,
}: {
  groupId: string;
  name: string;
  gender: Gender;
  initialRating: number;
}): Promise<{ ok: true; player: PlayerRecord } | { ok: false; error: string }> {
  const idempotencyKey = `guest_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
  const res = await createPlayerAction({
    groupId,
    name: name.trim(),
    gender,
    initialRating,
    idempotencyKey,
  });
  if (!res.ok) {
    return { ok: false, error: res.error };
  }
  return { ok: true, player: { ...res.data, gender } };
}

export function useTournamentGuestForm({
  groupId,
  setPlayers,
  setSelectedPlayerIds,
  setError,
}: {
  groupId: string;
  setPlayers: Dispatch<SetStateAction<readonly PlayerRecord[]>>;
  setSelectedPlayerIds: Dispatch<SetStateAction<Set<string>>>;
  setError: Dispatch<SetStateAction<string | null>>;
}) {
  const [guestName, setGuestName] = useState("");
  const [guestGender, setGuestGender] = useState<Gender>("male");
  const [guestRating, setGuestRating] = useState(3.5);

  const handleAddGuest = async (e: FormEvent) => {
    e.preventDefault();
    if (!guestName.trim()) return;
    const ratingToAdd = guestRating;
    const genderToAdd = guestGender;

    try {
      const res = await createTournamentGuestPlayer({
        groupId,
        name: guestName,
        gender: genderToAdd,
        initialRating: ratingToAdd,
      });

      if (res.ok) {
        const newPlayer = res.player;
        setPlayers((prev) => [...prev, newPlayer]);
        setSelectedPlayerIds((prev) => new Set([...prev, newPlayer.id]));
        setGuestName("");
        setGuestGender("male");
        setGuestRating(3.5);
      } else {
        setError(res.error);
      }
    } catch {
      setError("Failed to add player.");
    }
  };

  return {
    guestName,
    setGuestName,
    guestGender,
    setGuestGender,
    guestRating,
    setGuestRating,
    handleAddGuest,
  };
}
