import type { LineupChoice } from "@relly/core/rounds/lineup-choice";

export * from "@relly/core/rounds/lineup-choice";

const CHANGE_EVENT = "lineup-choice-change";
const choiceKey = (sessionId: string) => `lineup-choice:${sessionId}`;

export function saveLineupChoice(sessionId: string, choice: LineupChoice): void {
  try {
    window.localStorage.setItem(choiceKey(sessionId), JSON.stringify(choice));
    window.dispatchEvent(new Event(CHANGE_EVENT));
  } catch {
    // Storage blocked: the reshuffle still applies until the page reloads.
  }
}

export function clearLineupChoice(sessionId: string): void {
  try {
    window.localStorage.removeItem(choiceKey(sessionId));
    window.dispatchEvent(new Event(CHANGE_EVENT));
  } catch {
    // Storage blocked: nothing persisted to clear.
  }
}

/** Raw stored value, for useSyncExternalStore (strings compare by value). */
export function readLineupChoiceSnapshot(sessionId: string): string {
  try {
    return window.localStorage.getItem(choiceKey(sessionId)) ?? "";
  } catch {
    return "";
  }
}

export function subscribeLineupChoice(onChange: () => void): () => void {
  window.addEventListener(CHANGE_EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(CHANGE_EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}
