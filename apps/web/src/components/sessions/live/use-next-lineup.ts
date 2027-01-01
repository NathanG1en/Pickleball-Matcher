"use client";

import { useMemo, useState, useSyncExternalStore } from "react";
import { proposeRoundFromSnapshot } from "@/lib/matchmaking/proposal";
import {
  defaultLineupSeed,
  parseLineupChoice,
  readLineupChoiceSnapshot,
  subscribeLineupChoice,
} from "@/lib/rounds/lineup-seed";
import { proposalFromKeptLineup } from "@/lib/rounds/kept-lineup";
import type {
  AttendanceRecord,
  PlayerRecord,
  RoundProposal,
  SessionRecord,
  StartedRoundRecord,
} from "@/lib/domain/types";

/**
 * Where the next round's lineup comes from (#291). Its default seed is fixed per session and
 * round, so reloads and other organizer devices agree. A Reshuffle or variety change made on
 * this device is remembered until that round starts. While a round is being played, the
 * round after it is proposed ahead (`preGeneratedProposal`).
 */
export function useNextLineup({
  sessionId,
  canManage,
  currentSession,
  sessionPlayers,
  currentAttendance,
  rounds,
  latestStarted,
  isRoundInProgress,
  regeneratedProposal,
  initialProposal,
}: {
  sessionId: string;
  canManage: boolean;
  currentSession: SessionRecord;
  sessionPlayers: readonly PlayerRecord[];
  currentAttendance: readonly AttendanceRecord[];
  rounds: readonly StartedRoundRecord[];
  latestStarted: StartedRoundRecord | undefined;
  isRoundInProgress: boolean;
  regeneratedProposal: RoundProposal | null;
  initialProposal: RoundProposal | null;
}) {
  const proposalRoundNumber = (latestStarted?.round.roundNumber ?? 0) + (isRoundInProgress ? 0 : 1);
  const storedLineupChoiceRaw = useSyncExternalStore(
    subscribeLineupChoice,
    () => readLineupChoiceSnapshot(sessionId),
    () => "",
  );
  const storedLineupChoice = parseLineupChoice(storedLineupChoiceRaw, proposalRoundNumber, currentSession.version);
  const storedChoiceProposal = useMemo(() => {
    if (!storedLineupChoice || isRoundInProgress || !canManage) return null;
    if (storedLineupChoice.lineup) return proposalFromKeptLineup(storedLineupChoice.lineup, storedLineupChoice.seed);
    try {
      return proposeRoundFromSnapshot(
        { session: currentSession, players: sessionPlayers, attendance: currentAttendance, rounds },
        storedLineupChoice.seed,
        storedLineupChoice.temperature,
      );
    } catch {
      return null;
    }
    // storedLineupChoice is re-parsed every render; its raw string is the stable dependency.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storedLineupChoiceRaw, proposalRoundNumber, isRoundInProgress, canManage, currentSession, sessionPlayers, currentAttendance, rounds]);
  const activeProposal = regeneratedProposal ?? storedChoiceProposal ?? initialProposal;

  const [varietyOverride, setMatchmakingVariety] = useState<number | null>(null);
  const [upcomingSeedOffset, setUpcomingSeedOffset] = useState(0);
  const matchmakingVariety = varietyOverride ?? storedLineupChoice?.temperature ?? 0;

  const preGeneratedProposal = useMemo(() => {
    if (!latestStarted || latestStarted.round.status !== "started") return null;
    try {
      return proposeRoundFromSnapshot(
        { session: currentSession, players: sessionPlayers, attendance: currentAttendance, rounds },
        defaultLineupSeed(currentSession.id, latestStarted.round.roundNumber + 1) + upcomingSeedOffset,
        matchmakingVariety,
      );
    } catch {
      return null;
    }
  }, [currentSession, sessionPlayers, currentAttendance, rounds, latestStarted, matchmakingVariety, upcomingSeedOffset]);

  return {
    proposalRoundNumber,
    activeProposal,
    matchmakingVariety,
    setMatchmakingVariety,
    preGeneratedProposal,
    /** Proposes a different round to follow the one being played. */
    rerollUpcoming: () => setUpcomingSeedOffset((n) => n + 1),
  };
}
