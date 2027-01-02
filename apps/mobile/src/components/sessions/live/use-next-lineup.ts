import { useEffect, useMemo, useState } from "react";

import type { RoundProposal } from "@relly/core";
import { candidateKey, proposeRoundFromSnapshot } from "@relly/core/matchmaking/proposal";
import { proposalFromKeptLineup } from "@relly/core/rounds/kept-lineup";
import { defaultLineupSeed, parseLineupChoice, type LineupChoice } from "@relly/core/rounds/lineup-choice";
import type { Lineup } from "@relly/core/rounds/lineup-editing";
import type { LiveSnapshot } from "@/lib/live-session";
import { EMPTY_STORED_LINEUP, loadStoredLineup, saveStoredLineup, serializeChoice, type StoredLineup } from "@/lib/lineup-storage";

const randomSeed = () => Math.floor(Math.random() * 0xffff_ffff);

function propose(snapshot: LiveSnapshot, seed: number, variety: number): { proposal: RoundProposal | null; error: string | null } {
  try {
    const { session, players, attendance, startedRounds } = snapshot;
    return { proposal: proposeRoundFromSnapshot({ session, players, attendance, rounds: startedRounds }, seed, variety), error: null };
  } catch (error) {
    return { proposal: null, error: error instanceof Error ? error.message : "Could not make a lineup." };
  }
}

/**
 * Where the next round's lineup comes from, as on web (`use-next-lineup.ts`): a fixed seed for the
 * session and round, so every organizer sees the same one, until someone reshuffles on this phone.
 * While a round is being played, `upcoming` is the one after it.
 */
export function useNextLineup(snapshot: LiveSnapshot) {
  const { session, startedRounds, viewer } = snapshot;
  const latest = startedRounds.at(-1);
  const inProgress = latest?.round.status === "started";
  const nextRoundNumber = (latest?.round.roundNumber ?? 0) + 1;
  const canPropose = viewer.canOrganize && session.status === "active";

  const [stored, setStored] = useState<StoredLineup | null>(null);
  const [varietyOverride, setVarietyOverride] = useState<number | null>(null);
  const [rerolls, setRerolls] = useState(0);

  useEffect(() => {
    let current = true;
    void loadStoredLineup(session.id).then((value) => {
      if (current) setStored(value);
    });
    return () => {
      current = false;
    };
  }, [session.id]);

  const store = (next: StoredLineup) => {
    setStored(next);
    void saveStoredLineup(session.id, next);
  };

  const choiceRaw = stored?.choice ?? "";
  const choice = useMemo(
    () => parseLineupChoice(choiceRaw, nextRoundNumber, session.version),
    [choiceRaw, nextRoundNumber, session.version],
  );
  const variety = varietyOverride ?? choice?.temperature ?? 0;
  const isLoaded = stored !== null;

  const { proposal, error } = useMemo(() => {
    if (!canPropose || inProgress || !isLoaded) return { proposal: null, error: null };
    if (choice?.lineup) return { proposal: proposalFromKeptLineup(choice.lineup, choice.seed), error: null };
    return propose(snapshot, choice?.seed ?? defaultLineupSeed(session.id, nextRoundNumber), choice?.temperature ?? 0);
  }, [canPropose, inProgress, isLoaded, choice, snapshot, session.id, nextRoundNumber]);

  const upcoming = useMemo(
    () =>
      canPropose && inProgress
        ? propose(snapshot, defaultLineupSeed(session.id, nextRoundNumber) + rerolls, variety).proposal
        : null,
    [canPropose, inProgress, snapshot, session.id, nextRoundNumber, rerolls, variety],
  );

  const choose = (next: LineupChoice) => store({ choice: serializeChoice(next), edits: null });

  /** Shows a different lineup. Returns what to tell the organizer when there isn't one. */
  const reshuffle = (nextVariety = variety): string | null => {
    const currentKey = proposal ? candidateKey(proposal) : "";
    for (let attempt = 0; attempt < 4; attempt += 1) {
      const seed = randomSeed();
      const result = propose(snapshot, seed, nextVariety);
      if (!result.proposal) return result.error;
      if (candidateKey(result.proposal) !== currentKey) {
        choose({ roundNumber: nextRoundNumber, sessionVersion: session.version, seed, temperature: nextVariety });
        return null;
      }
    }
    return "No alternative lineup was found. The current lineup remains the fairest available matchup.";
  };

  return {
    isLoaded,
    nextRoundNumber,
    proposal,
    proposalError: error,
    upcoming,
    rerollUpcoming: () => setRerolls((count) => count + 1),
    variety,
    setVariety: setVarietyOverride,
    reshuffle,
    choose,
    edits: stored?.edits ?? null,
    saveEdits: (context: string, lineup: Lineup | null) =>
      store({ choice: choiceRaw, edits: lineup ? { context, lineup } : null }),
    clear: () => store(EMPTY_STORED_LINEUP),
  };
}

export type NextLineup = ReturnType<typeof useNextLineup>;
