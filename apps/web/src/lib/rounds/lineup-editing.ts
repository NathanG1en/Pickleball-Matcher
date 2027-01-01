/**
 * Hand edits to a proposed round's lineup (#291): swapping players, benching them and moving them
 * onto a team. Each step takes the lineup and returns the next one, so the current round view only
 * keeps the result in state.
 */

export interface LineupCourt {
  readonly courtNumber: number;
  readonly team1: readonly string[];
  readonly team2: readonly string[];
}

export interface Lineup {
  readonly courts: readonly LineupCourt[];
  readonly sitting: readonly string[];
}

type TeamKey = "team1" | "team2";

interface Seat {
  readonly courtIndex: number;
  readonly team: TeamKey;
  readonly index: number;
}

/** A copy of the proposal the view can edit without touching the props it came from. */
export function copyLineup(courts: readonly LineupCourt[], sitting: readonly string[]): Lineup {
  return {
    courts: courts.map((c) => ({ ...c, team1: [...c.team1], team2: [...c.team2] })),
    sitting: [...sitting],
  };
}

function findSeat(courts: readonly LineupCourt[], playerId: string): Seat | null {
  let seat: Seat | null = null;
  courts.forEach((c, courtIndex) => {
    const inTeam1 = c.team1.indexOf(playerId);
    if (inTeam1 !== -1) seat = { courtIndex, team: "team1", index: inTeam1 };
    const inTeam2 = c.team2.indexOf(playerId);
    if (inTeam2 !== -1) seat = { courtIndex, team: "team2", index: inTeam2 };
  });
  return seat;
}

function seatPlayer(courts: readonly LineupCourt[], seat: Seat, playerId: string): LineupCourt[] {
  return courts.map((c, courtIndex) => {
    if (courtIndex !== seat.courtIndex) return c;
    const team1 = [...c.team1];
    const team2 = [...c.team2];
    if (seat.team === "team1") team1[seat.index] = playerId;
    else team2[seat.index] = playerId;
    return { ...c, team1, team2 };
  });
}

/** Swaps two players wherever they are: on courts, sitting, or one of each. */
export function swapLineupPlayers(lineup: Lineup, idA: string, idB: string): Lineup {
  if (idA === idB) return lineup;
  const seatA = findSeat(lineup.courts, idA);
  const seatB = findSeat(lineup.courts, idB);
  const isASitting = lineup.sitting.includes(idA);
  const isBSitting = lineup.sitting.includes(idB);

  if (seatA && seatB) {
    return { ...lineup, courts: seatPlayer(seatPlayer(lineup.courts, seatA, idB), seatB, idA) };
  }
  if (seatA && isBSitting) {
    return {
      courts: seatPlayer(lineup.courts, seatA, idB),
      sitting: lineup.sitting.map((id) => (id === idB ? idA : id)),
    };
  }
  if (seatB && isASitting) {
    return {
      courts: seatPlayer(lineup.courts, seatB, idA),
      sitting: lineup.sitting.map((id) => (id === idA ? idB : id)),
    };
  }
  if (isASitting && isBSitting) {
    const sitting = [...lineup.sitting];
    const indexA = sitting.indexOf(idA);
    const indexB = sitting.indexOf(idB);
    sitting[indexA] = idB;
    sitting[indexB] = idA;
    return { ...lineup, sitting };
  }
  return lineup;
}

/** Takes a player off their court and adds them to the end of the sitting pool. */
export function benchLineupPlayer(lineup: Lineup, playerId: string): Lineup {
  if (lineup.sitting.includes(playerId)) return lineup;
  return {
    courts: lineup.courts.map((c) => ({
      ...c,
      team1: c.team1.filter((id) => id !== playerId),
      team2: c.team2.filter((id) => id !== playerId),
    })),
    sitting: [...lineup.sitting, playerId],
  };
}

/** Moves a player into an open slot on a team, from a court or from sitting. */
export function moveLineupPlayerToTeam(lineup: Lineup, playerId: string, courtNumber: number, team: 1 | 2): Lineup {
  return {
    sitting: lineup.sitting.filter((id) => id !== playerId),
    courts: lineup.courts.map((c) => {
      const team1 = c.team1.filter((id) => id !== playerId);
      const team2 = c.team2.filter((id) => id !== playerId);
      if (c.courtNumber === courtNumber) {
        if (team === 1 && team1.length < 2) return { ...c, team1: [...team1, playerId], team2 };
        if (team === 2 && team2.length < 2) return { ...c, team1, team2: [...team2, playerId] };
      }
      return { ...c, team1, team2 };
    }),
  };
}

/** Whether the edited lineup differs from the proposal: courts in order, sitting in any order. */
export function lineupDiffers(proposal: Lineup, current: Lineup): boolean {
  if (current.courts.length !== proposal.courts.length) return true;
  for (let i = 0; i < proposal.courts.length; i++) {
    const orig = proposal.courts[i];
    const curr = current.courts[i];
    if (!curr) return true;
    if (orig.courtNumber !== curr.courtNumber) return true;
    if (orig.team1.join(",") !== curr.team1.join(",")) return true;
    if (orig.team2.join(",") !== curr.team2.join(",")) return true;
  }
  const origSit = proposal.sitting.slice().sort().join(",");
  const currSit = current.sitting.slice().sort().join(",");
  return origSit !== currSit;
}

/** How many players stand somewhere other than where the proposal put them. */
export function countLineupChanges(proposal: Lineup, current: Lineup): number {
  let diff = 0;
  const origSitSet = new Set(proposal.sitting);
  for (const id of current.sitting) {
    if (!origSitSet.has(id)) diff += 1;
  }
  current.courts.forEach((curr, idx) => {
    const orig = proposal.courts[idx];
    if (!orig) {
      diff += curr.team1.length + curr.team2.length;
      return;
    }
    const origT1 = new Set(orig.team1);
    const origT2 = new Set(orig.team2);
    curr.team1.forEach((id) => {
      if (!origT1.has(id)) diff += 1;
    });
    curr.team2.forEach((id) => {
      if (!origT2.has(id)) diff += 1;
    });
  });
  return diff;
}

/** Valid play is 1v1, 2v2 or 2v1; an empty court is inactive. One message per invalid court. */
export function lineupErrors(courts: readonly LineupCourt[]): string[] {
  const errors: string[] = [];
  for (const c of courts) {
    const total = c.team1.length + c.team2.length;
    if (total === 0) continue;
    const valid = (c.team1.length === 1 && c.team2.length === 1) ||
      (c.team1.length === 2 && c.team2.length === 2) ||
      (c.team1.length === 2 && c.team2.length === 1) ||
      (c.team1.length === 1 && c.team2.length === 2);
    if (!valid) errors.push(`Court ${c.courtNumber} must be 1v1, 2v2, or 2v1.`);
  }
  return errors;
}
