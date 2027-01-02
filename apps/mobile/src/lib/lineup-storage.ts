import AsyncStorage from "@react-native-async-storage/async-storage";

import type { LineupChoice } from "@relly/core/rounds/lineup-choice";
import type { Lineup } from "@relly/core/rounds/lineup-editing";

/** What the organizer did to the next round's lineup on this phone, kept until that round starts. */
export interface StoredLineup {
  /** A reshuffle, variety change or Edit Lineup; `parseLineupChoice` checks it still applies. */
  readonly choice: string;
  /** Hand edits, and the proposal they were made on. */
  readonly edits: { readonly context: string; readonly lineup: Lineup } | null;
}

export const EMPTY_STORED_LINEUP: StoredLineup = { choice: "", edits: null };

const keyFor = (sessionId: string) => `relly_lineup_${sessionId}`;

export async function loadStoredLineup(sessionId: string): Promise<StoredLineup> {
  try {
    const parsed: unknown = JSON.parse((await AsyncStorage.getItem(keyFor(sessionId))) ?? "null");
    return parsed && typeof parsed === "object" ? { ...EMPTY_STORED_LINEUP, ...parsed } : EMPTY_STORED_LINEUP;
  } catch {
    return EMPTY_STORED_LINEUP;
  }
}

export async function saveStoredLineup(sessionId: string, stored: StoredLineup): Promise<void> {
  try {
    if (!stored.choice && !stored.edits) await AsyncStorage.removeItem(keyFor(sessionId));
    else await AsyncStorage.setItem(keyFor(sessionId), JSON.stringify(stored));
  } catch {
    // A full disk only loses the reminder; the lineup on screen still works.
  }
}

export function serializeChoice(choice: LineupChoice): string {
  return JSON.stringify(choice);
}
