import type {
  AttendanceRecord,
  MatchPlayerRecord,
  MatchRecord,
  RoundProposal,
  StartedRoundRecord,
} from "@/lib/domain/types";

/**
 * The live session screen's local changes to its rounds, scores and attendance, as pure functions
 * (#233). Each returns new arrays and leaves its input alone. The screen applies them optimistically
 * while a write is in flight, and reconciles them with the server's rounds when those arrive.
 */

type Rounds = readonly StartedRoundRecord[];

/** Typed-but-unsaved scores, by match id. */
export type ScoreDraftMap = Readonly<Record<string, { readonly team1: string; readonly team2: string }>>;

export interface RecordedScore {
  readonly matchId: string;
  readonly team1Score: number;
  readonly team2Score: number;
  /** The server's completion time, when it returned one. */
  readonly completedAt?: Date | null;
}

/**
 * Marks each match as completed with its score, bumping its version. With `now`, a match without a
 * completion time gets the server's, else keeps its own, else `now`; without it, completion times
 * are left as they are (advancing to the next round saves scores that way).
 */
export function recordScores(rounds: Rounds, scores: readonly RecordedScore[], now?: Date): StartedRoundRecord[] {
  return rounds.map((sr) => ({
    ...sr,
    matches: sr.matches.map((m) => {
      const saved = scores.find((s) => s.matchId === m.id);
      if (!saved) return m;
      return {
        ...m,
        status: "completed" as const,
        team1Score: saved.team1Score,
        team2Score: saved.team2Score,
        ...(now !== undefined ? { completedAt: saved.completedAt ?? m.completedAt ?? now } : {}),
        version: m.version + 1,
      };
    }),
  }));
}

/** Marks one match cancelled, bumping its version. */
export function cancelMatch(rounds: Rounds, matchId: string): StartedRoundRecord[] {
  return rounds.map((sr) => ({
    ...sr,
    matches: sr.matches.map((m) => (m.id === matchId ? { ...m, status: "cancelled" as const, version: m.version + 1 } : m)),
  }));
}

/** Marks one round completed at `completedAt`, bumping its version. */
export function completeRound(rounds: Rounds, roundId: string, completedAt: Date | null): StartedRoundRecord[] {
  return rounds.map((sr) =>
    sr.round.id === roundId
      ? { ...sr, round: { ...sr.round, status: "completed" as const, completedAt, version: sr.round.version + 1 } }
      : sr,
  );
}

/** Drops the given matches' drafts. */
export function withoutDrafts(drafts: ScoreDraftMap, matchIds: Iterable<string>): Record<string, { team1: string; team2: string }> {
  const next = { ...drafts };
  for (const id of matchIds) delete next[id];
  return next;
}

/** One draft changed, starting from the match's saved score when it had no draft yet. */
export function withDraftScore(
  drafts: ScoreDraftMap,
  match: { readonly id: string; readonly team1Score: number | null; readonly team2Score: number | null },
  team: "team1" | "team2",
  value: string,
): Record<string, { team1: string; team2: string }> {
  return {
    ...drafts,
    [match.id]: {
      ...(drafts[match.id] ?? {
        team1: match.team1Score !== null ? String(match.team1Score) : "",
        team2: match.team2Score !== null ? String(match.team2Score) : "",
      }),
      [team]: value,
    },
  };
}

/**
 * A pickup game added to its round, replacing any earlier copy. When the round isn't on screen yet
 * (no round had started), it is added as a completed round of its own, timed at the game.
 */
export function addPickupMatch(
  rounds: Rounds,
  match: MatchRecord,
  matchPlayers: readonly MatchPlayerRecord[],
  sessionId: string,
  now: Date,
): { readonly rounds: StartedRoundRecord[]; readonly addedRound: boolean } {
  const target = rounds.find((sr) => sr.round.id === match.roundId);
  if (!target) {
    const completedDate =
      match.completedAt instanceof Date ? match.completedAt : match.completedAt ? new Date(match.completedAt) : now;
    const newRoundRecord: StartedRoundRecord = {
      round: {
        id: match.roundId,
        sessionId,
        roundNumber: rounds.length + 1,
        status: "completed",
        seed: 0,
        scoreBreakdown: { playingTime: 0, consecutiveSit: 0, partnerRepeat: 0, skillBalance: 0, opponentRepeat: 0, tieBreak: 0, total: 0 },
        createdAt: completedDate,
        startedAt: completedDate,
        completedAt: completedDate,
        version: 1,
      },
      matches: [match],
      matchPlayers: [...matchPlayers],
      sits: [],
    };
    return { rounds: [...rounds, newRoundRecord], addedRound: true };
  }
  return {
    rounds: rounds.map((sr) =>
      sr.round.id !== match.roundId
        ? sr
        : {
            ...sr,
            matches: [...sr.matches.filter((m) => m.id !== match.id), match],
            matchPlayers: [...(sr.matchPlayers ?? []).filter((mp) => mp.matchId !== match.id), ...matchPlayers],
          },
    ),
    addedRound: false,
  };
}

/** The ids the screen gives a round it shows before the server has started it. */
export function optimisticRoundIds(sessionId: string, roundNumber: number, seed: number) {
  return {
    roundId: `temp_round_${sessionId}_${roundNumber}_${seed}`,
    matchId: (courtIndex: number) => `temp_match_${sessionId}_${roundNumber}_${courtIndex}`,
  };
}

/** The next round as it will start from `proposal`, shown while the server starts it. */
export function optimisticNextRound(
  proposal: RoundProposal,
  sessionId: string,
  latest: StartedRoundRecord,
): StartedRoundRecord {
  const nextRoundNumber = latest.round.roundNumber + 1;
  const ids = optimisticRoundIds(sessionId, nextRoundNumber, proposal.seed);
  return {
    round: {
      id: ids.roundId,
      sessionId,
      roundNumber: nextRoundNumber,
      status: "started",
      seed: proposal.seed,
      scoreBreakdown: proposal.scoreBreakdown,
      createdAt: latest.round.createdAt,
      startedAt: latest.round.createdAt,
      completedAt: null,
      version: 1,
    },
    matches: proposal.courts.map((court, i) => ({
      id: ids.matchId(i),
      roundId: ids.roundId,
      courtNumber: court.courtNumber,
      rated: court.team1.length === 2 && court.team2.length === 2,
      status: "pending",
      team1Score: null,
      team2Score: null,
      completedAt: null,
      version: 1,
    })),
    matchPlayers: proposal.courts.flatMap((court, i) => [
      ...court.team1.map((playerId) => ({ matchId: ids.matchId(i), playerId, team: 1 as const, ratingBefore: null, ratingAfter: null })),
      ...court.team2.map((playerId) => ({ matchId: ids.matchId(i), playerId, team: 2 as const, ratingBefore: null, ratingAfter: null })),
    ]),
    sits: proposal.sitting.map((playerId) => ({ roundId: ids.roundId, playerId })),
  };
}

/**
 * After the server saved the latest round's scores, completed it and started the next: drops the
 * latest round and any optimistic one, then adds the latest round back with the server's round
 * record and the saved scores, followed by the round the server started.
 */
export function replaceAdvancedRounds(
  rounds: Rounds,
  latest: StartedRoundRecord,
  completedRound: StartedRoundRecord["round"],
  startedRound: StartedRoundRecord,
  scores: readonly RecordedScore[],
): StartedRoundRecord[] {
  return [
    ...rounds.filter((sr) => sr.round.id !== latest.round.id && !sr.round.id.startsWith("temp_")),
    { ...recordScores([latest], scores)[0], round: completedRound },
    startedRound,
  ];
}

/** Takes the latest round off screen after an undo or edit lineup. */
export function removeRound(rounds: Rounds, roundId: string): StartedRoundRecord[] {
  return rounds.filter((r) => r.round.id !== roundId);
}

/** No one joins or leaves after `nextRound`, once the rounds after it are gone. */
export function clampAttendanceToRound(attendance: readonly AttendanceRecord[], nextRound: number): AttendanceRecord[] {
  return attendance.map((a) => ({
    ...a,
    joinedRound: Math.min(a.joinedRound, nextRound),
    leftRound: a.leftRound !== null ? Math.min(a.leftRound, nextRound) : null,
  }));
}

/** Adds a sit-out for the player in one round, unless they already sit out there. */
export function addSitOut(rounds: Rounds, roundId: string, playerId: string): StartedRoundRecord[] {
  return rounds.map((sr) =>
    sr.round.id === roundId && !sr.sits.some((s) => s.playerId === playerId)
      ? { ...sr, sits: [...sr.sits, { roundId: sr.round.id, playerId }] }
      : sr,
  );
}

/**
 * The round in progress after a player's attendance changes. Someone arriving who isn't in a game
 * sits out this round; someone leaving who was only due to join after this round no longer sits out.
 */
export function updateSitsForAttendance(
  rounds: Rounds,
  roundId: string,
  playerId: string,
  wasPresent: boolean,
  existingRecord: AttendanceRecord | undefined,
): StartedRoundRecord[] {
  return rounds.map((sr) => {
    if (sr.round.id !== roundId) return sr;
    const playingInSr = sr.matchPlayers.some((mp) => mp.playerId === playerId);
    if (!wasPresent && !playingInSr) {
      if (sr.sits.some((s) => s.playerId === playerId)) return sr;
      return { ...sr, sits: [...sr.sits, { roundId: sr.round.id, playerId }] };
    }
    if (wasPresent && existingRecord && existingRecord.joinedRound > sr.round.roundNumber) {
      return { ...sr, sits: sr.sits.filter((s) => s.playerId !== playerId) };
    }
    return sr;
  });
}

/**
 * Attendance after a player is marked present (`wasPresent` false) or as leaving (true), effective
 * from the round after `currentRoundNumber`. A player already present keeps their earlier join.
 */
export function updateAttendance(
  attendance: readonly AttendanceRecord[],
  sessionId: string,
  playerId: string,
  wasPresent: boolean,
  currentRoundNumber: number,
): AttendanceRecord[] {
  const nextRound = currentRoundNumber + 1;
  const exists = attendance.find((a) => a.playerId === playerId);
  if (!exists) {
    return [...attendance, { sessionId, playerId, joinedRound: nextRound, leftRound: !wasPresent ? null : nextRound }];
  }
  return attendance.map((a) =>
    a.playerId === playerId
      ? {
          ...a,
          joinedRound: !wasPresent ? (a.leftRound === null ? Math.min(a.joinedRound, nextRound) : nextRound) : a.joinedRound,
          leftRound: !wasPresent ? null : nextRound,
        }
      : a,
  );
}

/** Matches whose version rose between two server copies of the rounds. */
export function matchesUpdatedOnServer(previous: Rounds, next: Rounds): string[] {
  const prevMatchVersions = new Map<string, number>();
  for (const sr of previous) for (const m of sr.matches) prevMatchVersions.set(m.id, m.version);
  const updated: string[] = [];
  for (const sr of next) {
    for (const m of sr.matches) {
      const prevVer = prevMatchVersions.get(m.id);
      if (prevVer !== undefined && m.version > prevVer) updated.push(m.id);
    }
  }
  return updated;
}

/**
 * Drafts after new server rounds arrive: a match someone else saved loses its draft here. Returns
 * the same object when nothing changes.
 */
export function draftsAfterServerUpdate<D extends ScoreDraftMap>(drafts: D, previous: Rounds, next: Rounds): D | Record<string, { team1: string; team2: string }> {
  const updatedMatchIds = matchesUpdatedOnServer(previous, next);
  if (updatedMatchIds.length > 0 && Object.keys(drafts).some((id) => updatedMatchIds.includes(id))) {
    return withoutDrafts(drafts, updatedMatchIds);
  }
  return drafts;
}

/**
 * The server's rounds, keeping this screen's copy of any match the server still has pending but
 * that was finished or cancelled here, or is being saved, so an in-flight write doesn't flicker back.
 */
export function reconcileServerRounds(
  serverRounds: Rounds,
  localRounds: Rounds,
  savingMatchIds: ReadonlySet<string>,
): StartedRoundRecord[] {
  return serverRounds.map((sr) => {
    const localSr = localRounds.find((l) => l.round.id === sr.round.id);
    return {
      ...sr,
      matches: sr.matches.map((serverMatch) => {
        if (serverMatch.status !== "pending") return serverMatch;
        const localMatch =
          localSr?.matches.find((lm) => lm.id === serverMatch.id) ??
          localRounds.flatMap((r) => r.matches).find((lm) => lm.id === serverMatch.id);
        if (localMatch && (localMatch.status !== "pending" || savingMatchIds.has(serverMatch.id))) {
          return localMatch;
        }
        return serverMatch;
      }),
    };
  });
}
