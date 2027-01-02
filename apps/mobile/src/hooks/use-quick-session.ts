import AsyncStorage from "@react-native-async-storage/async-storage";
import { useEffect, useState, useSyncExternalStore } from "react";

import { createIdempotencyKey } from "@relly/core";
import {
  addPlayerToTemporaryState,
  commitQuickRound,
  EMPTY_QUICK_DRAFT,
  proposeQuickRound,
  reshuffleQuickRound,
  startQuickSession,
  withQuickScore,
  type QuickRoundResult,
  type QuickSessionDraft,
} from "@relly/core/temporary/session";
import type { TemporaryGroupState } from "@relly/core/temporary/types";
import { createQuickSessionStore } from "@/lib/quick-session-store";

export const quickSessionStore = createQuickSessionStore(AsyncStorage, EMPTY_QUICK_DRAFT);

const randomSeed = () => Math.floor(Math.random() * 0xffff_ffff);
const newPlayerId = () => createIdempotencyKey("quick");

/** The quick session on this phone and everything that can be done to it without a connection. */
export function useQuickSession() {
  const state = useSyncExternalStore(quickSessionStore.subscribe, quickSessionStore.getState, quickSessionStore.getState);
  const [roundError, setRoundError] = useState<string | null>(null);
  const { session, draft } = state;

  useEffect(() => void quickSessionStore.load(), []);

  const setSession = (next: TemporaryGroupState) => void quickSessionStore.update({ session: next });
  const showRound = (proposal: QuickRoundResult) => {
    if (!session) return;
    setRoundError(proposal.ok ? null : proposal.error);
    if (proposal.ok) setSession({ ...session, currentRound: proposal.round });
  };

  return {
    ...state,
    roundError,
    setDraft: (next: QuickSessionDraft) => void quickSessionStore.update({ draft: next }),
    start: () => {
      const started = startQuickSession(draft, newPlayerId);
      if (started) setSession(started);
    },
    rename: (name: string) => session && setSession({ ...session, name }),
    /** Returns what is wrong with the name, or null once the player is in. */
    addPlayer: (name: string): string | null => {
      if (!session) return null;
      const result = addPlayerToTemporaryState(session, name, newPlayerId());
      if (!result.ok) return result.error;
      setSession(result.state);
      return null;
    },
    propose: () => session && showRound(proposeQuickRound(session, session.rounds.length + 1, randomSeed())),
    reshuffle: () => session && showRound(reshuffleQuickRound(session, randomSeed)),
    setScore: (courtIndex: number, team: 1 | 2, text: string) =>
      session && setSession(withQuickScore(session, courtIndex, team, text)),
    commitRound: () => session && setSession(commitQuickRound(session)),
    clear: () => {
      setRoundError(null);
      return quickSessionStore.update({ session: null, draft: EMPTY_QUICK_DRAFT, lastSave: null });
    },
  };
}

export type QuickSession = ReturnType<typeof useQuickSession>;
