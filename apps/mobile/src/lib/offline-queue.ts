import AsyncStorage from "@react-native-async-storage/async-storage";

import type { RellyApiClient } from "@relly/api-client";

const QUEUE_KEY = "relly_offline_score_queue_v1";

export interface QueuedScoreSubmission {
  readonly id: string;
  readonly groupId: string;
  readonly sessionId: string;
  readonly results: readonly {
    readonly matchId: string;
    readonly team1Score: number;
    readonly team2Score: number;
  }[];
  readonly createdAt: string;
}

export async function readOfflineQueue(): Promise<QueuedScoreSubmission[]> {
  try {
    const raw = await AsyncStorage.getItem(QUEUE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as QueuedScoreSubmission[]) : [];
  } catch {
    return [];
  }
}

export async function enqueueScoreSubmission(
  item: Omit<QueuedScoreSubmission, "createdAt">,
): Promise<void> {
  const queue = await readOfflineQueue();
  queue.push({ ...item, createdAt: new Date().toISOString() });
  await AsyncStorage.setItem(QUEUE_KEY, JSON.stringify(queue));
}

/**
 * Flushes queued score submissions in FIFO order using each item's idempotency key.
 * Stops on network failure and keeps remaining items queued.
 */
export async function flushOfflineQueue(
  api: RellyApiClient,
): Promise<{ flushed: number; remaining: number }> {
  const queue = await readOfflineQueue();
  if (queue.length === 0) return { flushed: 0, remaining: 0 };

  let flushed = 0;
  const remaining: QueuedScoreSubmission[] = [];

  for (let i = 0; i < queue.length; i += 1) {
    const item = queue[i]!;
    try {
      await api.sessions.recordResults(
        item.groupId,
        item.sessionId,
        { results: item.results },
        { idempotencyKey: item.id },
      );
      flushed += 1;
    } catch {
      remaining.push(...queue.slice(i));
      break;
    }
  }

  await AsyncStorage.setItem(QUEUE_KEY, JSON.stringify(remaining));
  return { flushed, remaining: remaining.length };
}
