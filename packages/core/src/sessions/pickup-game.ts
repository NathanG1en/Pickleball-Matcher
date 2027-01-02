import type { RoundProposal, StartedRoundRecord } from "../domain/types";

/** Who is free for a pickup game: sitting out, finished, or still on a court. */
export function computePlayerAvailability(
  activeRound?: StartedRoundRecord | null,
  activeProposal?: RoundProposal | null,
) {
  if (activeRound && activeRound.round.status === "started") {
    const sitting = new Set((activeRound.sits ?? []).map((s) => s.playerId));

    const finished = new Set(
      activeRound.matches
        .filter((m) => m.status === "completed")
        .flatMap((m) =>
          (activeRound.matchPlayers ?? [])
            .filter((mp) => mp.matchId === m.id)
            .map((mp) => mp.playerId),
        ),
    );

    const playing = new Map<string, number>();
    for (const match of activeRound.matches) {
      if (match.status === "pending") {
        const pids = (activeRound.matchPlayers ?? [])
          .filter((mp) => mp.matchId === match.id)
          .map((mp) => mp.playerId);
        for (const pid of pids) {
          playing.set(pid, match.courtNumber);
        }
      }
    }

    return { sitting, finished, playing };
  }

  if (activeProposal) {
    const sitting = new Set(activeProposal.sitting);
    const playing = new Map<string, number>();
    for (const court of activeProposal.courts) {
      for (const pid of [...court.team1, ...court.team2]) {
        playing.set(pid, court.courtNumber);
      }
    }
    return { sitting, finished: new Set<string>(), playing };
  }

  return {
    sitting: new Set<string>(),
    finished: new Set<string>(),
    playing: new Map<string, number>(),
  };
}

export interface PickupSlotState {
  t1p1: string;
  t1p2: string;
  t2p1: string;
  t2p2: string;
}

export function swapPickupSlot(
  current: PickupSlotState,
  targetSlot: "t1p1" | "t1p2" | "t2p1" | "t2p2",
  newPlayerId: string,
): PickupSlotState {
  if (!newPlayerId) {
    return { ...current, [targetSlot]: "" };
  }

  const previousInTarget = current[targetSlot];
  const next = { ...current };

  // If newPlayerId is already in another slot, swap: that slot gets previousInTarget
  for (const key of ["t1p1", "t1p2", "t2p1", "t2p2"] as const) {
    if (key !== targetSlot && current[key] === newPlayerId) {
      next[key] = previousInTarget;
    }
  }

  next[targetSlot] = newPlayerId;
  return next;
}
