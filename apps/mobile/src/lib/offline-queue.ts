import type { LineupInput, MatchScoreInput, RellyApiClient } from "@relly/api-client";

/**
 * Scores saved without a connection, sent later in the order they were entered (#354).
 *
 * Each signed-in account has its own list on the phone, so one person's scores are never sent as
 * another's. A score the server refuses stays in the list, with the reason, until the person tries
 * again or dismisses it. Storage is passed in so `tests/offline-queue.test.mjs` can run the rules
 * without a phone. `offline-sender.tsx` is the only place that calls `flush`.
 */

export type QueuedWrite =
  | {
      readonly kind: "match";
      readonly roundId: string;
      readonly matchId: string;
      readonly score: Omit<MatchScoreInput, "matchId">;
    }
  | {
      readonly kind: "round";
      readonly roundId: string;
      readonly roundNumber: number;
      readonly roundVersion: number;
      readonly sessionVersion: number;
      /** Scores typed for this round that were not sent or queued on their own. */
      readonly results: readonly MatchScoreInput[];
      readonly nextLineup: LineupInput | null;
      /** Stop on the proposed lineup instead of starting it (the Matchup Confirmation setting). */
      readonly reviewNext: boolean;
    }
  | {
      readonly kind: "game";
      readonly team1PlayerIds: readonly string[];
      readonly team2PlayerIds: readonly string[];
      readonly team1Score: number;
      readonly team2Score: number;
    };

/** One game as the person typed it, kept for showing when the server can't be asked. */
export interface QueuedScore {
  readonly team1: string;
  readonly team2: string;
  readonly team1Score: number;
  readonly team2Score: number;
}

export interface QueueDraft {
  readonly groupId: string;
  readonly sessionId: string;
  /** "Round 2 · Court 1", "Open play game" */
  readonly title: string;
  readonly sessionName: string;
  readonly scores: readonly QueuedScore[];
  readonly write: QueuedWrite;
}

export interface QueueEntry extends QueueDraft {
  /** Also the idempotency key, so a send whose answer got lost is never saved twice. */
  readonly id: string;
  readonly createdAt: string;
  /** It may have reached the server already, so it can't be changed, only sent again. */
  readonly attempted: boolean;
  /** Why the server said no. Null while it waits to be sent. */
  readonly refusal: string | null;
}

export type SendOutcome =
  | { readonly status: "sent"; readonly matchVersion?: number }
  | { readonly status: "unreachable" }
  | { readonly status: "refused"; readonly message: string };

export interface QueueStorage {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
}

export const ROUND_HELD_MESSAGE = "One of this round's scores wasn't saved, so the round wasn't finished.";

const keyFor = (accountId: string) => `relly_offline_scores_v2:${accountId}`;
const EMPTY: readonly QueueEntry[] = [];

const isMatch = (entry: QueueEntry, matchId: string) => entry.write.kind === "match" && entry.write.matchId === matchId;

/** Drops refused entries that a newer save for the same match or round makes out of date. */
function withoutRefused(entries: readonly QueueEntry[], write: QueuedWrite): readonly QueueEntry[] {
  return entries.filter((entry) => {
    if (entry.refusal === null) return true;
    if (write.kind === "match") return !isMatch(entry, write.matchId);
    return write.kind === "game" || entry.write.kind !== "round" || entry.write.roundId !== write.roundId;
  });
}

/** Adds an entry. A newer score for a match replaces one that was refused or never sent. */
function withEntry(entries: readonly QueueEntry[], next: QueueEntry): readonly QueueEntry[] {
  if (next.write.kind !== "match") return [...withoutRefused(entries, next.write), next];
  const { matchId } = next.write;
  const isReplaced = (entry: QueueEntry) => isMatch(entry, matchId) && (entry.refusal !== null || !entry.attempted);
  const index = entries.findIndex(isReplaced);
  if (index < 0) return [...entries, next];
  return entries.flatMap((entry, at) => (at === index ? [next] : isReplaced(entry) ? [] : [entry]));
}

/** After a match is saved, a later score typed for it starts from the saved version. */
function withSavedVersion(entries: readonly QueueEntry[], matchId: string, matchVersion: number): QueueEntry[] {
  return entries.map((entry) =>
    entry.write.kind === "match" && entry.write.matchId === matchId && entry.refusal === null
      ? { ...entry, write: { ...entry.write, score: { ...entry.write.score, matchVersion } } }
      : entry,
  );
}

function withRefusal(entries: readonly QueueEntry[], refused: QueueEntry, message: string): QueueEntry[] {
  const { write } = refused;
  if (write.kind === "match") {
    // The person has since typed another score for this match, so that one decides.
    const later = entries.slice(entries.findIndex(({ id }) => id === refused.id) + 1);
    if (later.some((entry) => isMatch(entry, write.matchId))) return entries.filter(({ id }) => id !== refused.id);
  }
  return entries.map((entry) => {
    if (entry.id === refused.id) return { ...entry, refusal: message };
    const isHeld =
      write.kind === "match" && entry.write.kind === "round" && entry.write.roundId === write.roundId && entry.refusal === null;
    return isHeld ? { ...entry, refusal: ROUND_HELD_MESSAGE } : entry;
  });
}

export function createOfflineQueue({
  storage,
  now,
  newId,
}: {
  readonly storage: QueueStorage;
  readonly now: () => Date;
  readonly newId: () => string;
}) {
  let accountId: string | null = null;
  let entries: readonly QueueEntry[] = EMPTY;
  let flushing: { readonly account: string; readonly done: Promise<void> } | null = null;
  const listeners = new Set<() => void>();

  // One change to the stored list at a time, so a send finishing can't drop a score just typed.
  let changes: Promise<unknown> = Promise.resolve();
  function inOrder<T>(run: () => Promise<T>): Promise<T> {
    const next = changes.then(run, run);
    changes = next.catch(() => undefined);
    return next;
  }

  function show(next: readonly QueueEntry[]) {
    entries = next;
    listeners.forEach((listener) => listener());
  }

  async function read(account: string): Promise<readonly QueueEntry[]> {
    const raw = await storage.getItem(keyFor(account));
    if (!raw) return EMPTY;
    try {
      const parsed: unknown = JSON.parse(raw);
      return Array.isArray(parsed) ? (parsed as QueueEntry[]) : EMPTY;
    } catch {
      return EMPTY;
    }
  }

  const change = (account: string, update: (current: readonly QueueEntry[]) => readonly QueueEntry[]) =>
    inOrder(async () => {
      const next = update(await read(account));
      if (next.length === 0) await storage.removeItem(keyFor(account));
      else await storage.setItem(keyFor(account), JSON.stringify(next));
      if (account === accountId) show(next);
      return next;
    });

  async function sendWaiting(account: string, send: (entry: QueueEntry) => Promise<SendOutcome>, onSent: (entry: QueueEntry) => void) {
    while (account === accountId) {
      const waiting = (await inOrder(() => read(account))).find((entry) => entry.refusal === null);
      if (!waiting) return;
      // Marked before it goes, so an edit made meanwhile joins the list instead of replacing it.
      const marked = await change(account, (current) =>
        current.map((entry) => (entry.id === waiting.id ? { ...entry, attempted: true } : entry)),
      );
      const entry = marked.find(({ id }) => id === waiting.id);
      if (!entry || entry.refusal !== null) continue;
      if (account !== accountId) return;
      const outcome = await send(entry);
      if (outcome.status === "unreachable") return;
      if (outcome.status === "refused") {
        await change(account, (current) => withRefusal(current, entry, outcome.message));
        continue;
      }
      await change(account, (current) => {
        const rest = current.filter(({ id }) => id !== entry.id);
        return entry.write.kind === "match" && outcome.matchVersion !== undefined
          ? withSavedVersion(rest, entry.write.matchId, outcome.matchVersion)
          : rest;
      });
      onSent(entry);
    }
  }

  return {
    newId,
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    /** The signed-in account's entries, oldest first. */
    getEntries: () => entries,

    /** Shows another account's entries, or none when signed out. Nothing is deleted. */
    open: async (account: string | null) => {
      accountId = account;
      show(EMPTY);
      if (!account) return;
      await inOrder(async () => {
        const stored = await read(account);
        if (account === accountId) show(stored);
      });
    },

    /** Rejects when the phone couldn't store it, so the caller keeps the typed score on screen. */
    add: async (account: string, draft: QueueDraft, options: { readonly id?: string; readonly attempted?: boolean } = {}) => {
      const entry: QueueEntry = {
        ...draft,
        id: options.id ?? newId(),
        createdAt: now().toISOString(),
        attempted: options.attempted ?? false,
        refusal: null,
      };
      await change(account, (current) => withEntry(current, entry));
      return entry;
    },

    /** Sends a refused entry again. A match score is sent as a replacement for whatever is there now. */
    retry: (account: string, entryId: string) =>
      change(account, (current) => {
        const target = current.find(({ id }) => id === entryId);
        if (!target?.refusal) return current;
        const { write } = target;
        return current.map((entry) => {
          if (entry.id === entryId) {
            return {
              ...entry,
              id: newId(),
              attempted: false,
              refusal: null,
              write: write.kind === "match" ? { ...write, score: { ...write.score, matchVersion: undefined } } : write,
            };
          }
          const wasHeld =
            write.kind === "match" &&
            entry.write.kind === "round" &&
            entry.write.roundId === write.roundId &&
            entry.refusal === ROUND_HELD_MESSAGE;
          return wasHeld ? { ...entry, refusal: null } : entry;
        });
      }),

    /** A score or round was saved directly, so an earlier refusal for it no longer matters. */
    settle: async (account: string, write: QueuedWrite) => {
      if (account === accountId && withoutRefused(entries, write).length === entries.length) return;
      await change(account, (current) => withoutRefused(current, write));
    },

    dismiss: (account: string, entryId: string) =>
      change(account, (current) => current.filter(({ id, refusal }) => id !== entryId || refusal === null)),

    /** Sends what is waiting, one at a time. Only one send runs at once. */
    flush: async (
      account: string,
      send: (entry: QueueEntry) => Promise<SendOutcome>,
      onSent: (entry: QueueEntry) => void,
    ): Promise<void> => {
      while (flushing) {
        const running = flushing;
        await running.done.catch(() => undefined);
        // That one also sent this account's entries, unless one was added as it finished.
        const hasNew = entries.some((entry) => entry.refusal === null && !entry.attempted);
        if (running.account === account && !hasNew) return;
      }
      const done = sendWaiting(account, send, onSent).finally(() => {
        flushing = null;
      });
      flushing = { account, done };
      await done;
    },
  };
}

export type OfflineQueue = ReturnType<typeof createOfflineQueue>;

const SEND_TIMEOUT_MS = 20_000;

/** Whether a failed call never got an answer from Relly, so sending it again could work. */
export function isConnectionFailure(error: unknown): boolean {
  if (!(error instanceof Error) || error.name !== "ApiClientError") return true;
  const { status } = error as Error & { readonly status?: number };
  // A Wi-Fi sign-in page answers 200 with something that isn't from Relly.
  return status === undefined || status < 400 || [408, 502, 503, 504].includes(status);
}

/** Sends one write with its own key. Throws what the API client throws. */
export async function sendWrite(
  api: Pick<RellyApiClient, "sessions" | "openPlay">,
  { id, groupId, sessionId, write }: Pick<QueueEntry, "id" | "groupId" | "sessionId" | "write">,
) {
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), SEND_TIMEOUT_MS);
  const options = { idempotencyKey: id, signal: abort.signal };
  try {
    if (write.kind === "match") {
      return (await api.sessions.recordResult(groupId, sessionId, write.matchId, write.score, options)).match;
    }
    if (write.kind === "game") {
      const { team1PlayerIds, team2PlayerIds, team1Score, team2Score } = write;
      await api.openPlay.submitGame(groupId, sessionId, { team1PlayerIds, team2PlayerIds, team1Score, team2Score }, options);
      return null;
    }
    const { roundId, roundVersion, sessionVersion, results, nextLineup, reviewNext } = write;
    if (reviewNext) {
      await api.sessions.completeRound(groupId, sessionId, { roundId, expectedVersion: roundVersion, results }, options);
    } else {
      await api.sessions.advanceRound(
        groupId,
        sessionId,
        { roundId, roundVersion, sessionVersion, results, proposal: nextLineup ?? undefined },
        options,
      );
    }
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/** The server's reason in words that make sense after the fact, away from the session screen. */
export function refusalMessage(write: QueuedWrite, message: string): string {
  if (write.kind === "match" && /a match changed/i.test(message)) {
    return "This game's score was changed somewhere else first. Try Again replaces it with yours.";
  }
  if (write.kind === "round" && /(session|round) changed|already finished|current started round|out of date/i.test(message)) {
    return "The session moved on before this was sent. Open it to see where it is now.";
  }
  return message;
}

export async function sendEntry(api: Pick<RellyApiClient, "sessions" | "openPlay">, entry: QueueEntry): Promise<SendOutcome> {
  try {
    const match = await sendWrite(api, entry);
    return { status: "sent", matchVersion: match?.version };
  } catch (error) {
    // An ended sign-in isn't a refusal: the entry waits for this account to sign in again.
    if (isConnectionFailure(error) || (error as { status?: number }).status === 401) return { status: "unreachable" };
    return { status: "refused", message: refusalMessage(entry.write, (error as Error).message) };
  }
}
