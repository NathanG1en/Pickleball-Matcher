import type { TemporaryGroupState } from "@relly/core/temporary/types";
import type { QuickSessionDraft } from "@relly/core/temporary/session";

/**
 * The quick session on this phone (#354): the setup form, then the players, rounds and typed
 * scores. It needs no connection or account, and stays until it is saved into a group or dropped.
 * Storage is passed in so the tests can run it without a phone.
 */
export interface StoredQuickSession {
  readonly draft: QuickSessionDraft;
  readonly session: TemporaryGroupState | null;
  /** The last save sent and its key, so sending exactly the same thing again can't save it twice. */
  readonly lastSave: { readonly key: string; readonly body: string } | null;
}

interface StoreState extends StoredQuickSession {
  readonly isLoaded: boolean;
  /** False when the phone couldn't store the last change. */
  readonly isStored: boolean;
}

const KEY = "relly_quick_session_v1";

export function createQuickSessionStore(
  storage: {
    getItem(key: string): Promise<string | null>;
    setItem(key: string, value: string): Promise<void>;
  },
  emptyDraft: QuickSessionDraft,
) {
  const empty: StoredQuickSession = { draft: emptyDraft, session: null, lastSave: null };
  let state: StoreState = { ...empty, isLoaded: false, isStored: true };
  let loading: Promise<void> | null = null;
  let writes: Promise<void> = Promise.resolve();
  const listeners = new Set<() => void>();

  function show(next: StoreState) {
    state = next;
    listeners.forEach((listener) => listener());
  }

  async function read() {
    let stored: Partial<StoredQuickSession> | null = null;
    try {
      stored = JSON.parse((await storage.getItem(KEY)) ?? "null") as Partial<StoredQuickSession> | null;
    } catch {
      // Unreadable: start with an empty form.
    }
    show({ ...empty, ...stored, isLoaded: true, isStored: true });
  }

  return {
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    getState: () => state,
    load: () => (loading ??= read()),
    /** Shows the change at once and stores it in the order it was made. */
    update: (changes: Partial<StoredQuickSession>): Promise<void> => {
      show({ ...state, ...changes });
      const { draft, session, lastSave } = state;
      const value = JSON.stringify({ draft, session, lastSave });
      writes = writes
        .then(() => storage.setItem(KEY, value))
        .then(
          () => state.isStored || show({ ...state, isStored: true }),
          () => show({ ...state, isStored: false }),
        )
        .then(() => undefined);
      return writes;
    },
  };
}

export type QuickSessionStore = ReturnType<typeof createQuickSessionStore>;

/** The key for a save: the same one while what is sent hasn't changed, or a new one. */
export function saveKeyFor(last: StoredQuickSession["lastSave"], body: string, newKey: () => string): string {
  return last?.body === body ? last.key : newKey();
}
