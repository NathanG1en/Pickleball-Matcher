import AsyncStorage from "@react-native-async-storage/async-storage";
import { useCallback, useMemo, useSyncExternalStore } from "react";

import { createIdempotencyKey, type MatchRecord } from "@relly/core";
import { useNetworkStatus } from "@/hooks/use-network-status";
import { useAuth } from "@/lib/auth-context";
import { createOfflineQueue, isConnectionFailure, sendWrite, type QueueDraft, type QueueEntry } from "@/lib/offline-queue";

/** The one queue on this phone. `OfflineSender` opens it for the signed-in account and sends it. */
export const offlineQueue = createOfflineQueue({
  storage: AsyncStorage,
  now: () => new Date(),
  newId: () => createIdempotencyKey("score"),
});

export const isWaiting = (entry: QueueEntry) => entry.refusal === null;
export const isRefused = (entry: QueueEntry) => entry.refusal !== null;

export function useQueuedScores(): readonly QueueEntry[] {
  return useSyncExternalStore(offlineQueue.subscribe, offlineQueue.getEntries, offlineQueue.getEntries);
}

/** Retrying and discarding what the server refused. */
export function useRefusedScores() {
  const { account } = useAuth();
  const accountId = account?.id;
  return useMemo(
    () => ({
      retry: (entry: QueueEntry) => void (accountId && offlineQueue.retry(accountId, entry.id)),
      discard: (entry: QueueEntry) => void (accountId && offlineQueue.dismiss(accountId, entry.id)),
    }),
    [accountId],
  );
}

export type SaveResult =
  | { readonly status: "sent"; readonly match: MatchRecord | null }
  /** Kept on this phone and sent later by `OfflineSender`. */
  | { readonly status: "queued" };

/** A session's saves: sent now when the phone is online, or kept and sent later. */
export function useSessionSaves(sessionId: string) {
  const { api, account } = useAuth();
  const accountId = account?.id ?? null;
  const { isOnline } = useNetworkStatus();
  const queued = useQueuedScores();
  const entries = useMemo(() => queued.filter((entry) => entry.sessionId === sessionId), [queued, sessionId]);

  /** Throws the server's refusal, like any other call. The caller keeps the typed score on screen. */
  const save = useCallback(
    async (draft: QueueDraft): Promise<SaveResult> => {
      if (!accountId) throw new Error("Sign in to save scores.");
      // Anything already waiting for this session goes first.
      const goesLater = !isOnline || offlineQueue.getEntries().some((entry) => entry.sessionId === sessionId && isWaiting(entry));
      if (goesLater) {
        await offlineQueue.add(accountId, draft);
        return { status: "queued" };
      }
      const id = offlineQueue.newId();
      try {
        const match = await sendWrite(api, { ...draft, id });
        await offlineQueue.settle(accountId, draft.write).catch(() => undefined);
        return { status: "sent", match };
      } catch (error) {
        if (!isConnectionFailure(error)) throw error;
        // It may have arrived with only the answer lost, so it keeps the same key.
        await offlineQueue.add(accountId, draft, { id, attempted: true });
        return { status: "queued" };
      }
    },
    [accountId, api, isOnline, sessionId],
  );

  return { entries, isOnline, save };
}

export type SessionSaves = ReturnType<typeof useSessionSaves>;
