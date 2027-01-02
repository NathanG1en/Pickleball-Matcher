import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { AppState } from "react-native";

import { Dialog } from "@/components/ui";
import { isRefused, isWaiting, offlineQueue, useQueuedScores } from "@/hooks/use-offline-scores";
import { useNetworkStatus } from "@/hooks/use-network-status";
import { useAuth } from "@/lib/auth-context";
import { sendEntry, type QueueEntry } from "@/lib/offline-queue";
import { RefusedScoreList } from "./refused-score-list";

const RETRY_MS = 30_000;

/**
 * Mounted once at the root of the app: the only place queued scores are sent from, whichever
 * screen is open. Sends when a score is added, the connection returns, the app comes back to the
 * front, and every 30 seconds while something waits. Opens a dialog when the server refuses one.
 */
export function OfflineSender() {
  const { account, api, isLoading } = useAuth();
  const accountId = account?.id ?? null;
  const { isOnline } = useNetworkStatus();
  const queryClient = useQueryClient();
  const router = useRouter();
  const entries = useQueuedScores();
  const waitingIds = entries.filter(isWaiting).map(({ id }) => id).join();
  const [seenIds, setSeenIds] = useState<ReadonlySet<string>>(() => new Set());

  useEffect(() => {
    if (!isLoading) offlineQueue.open(accountId).catch(() => undefined);
  }, [accountId, isLoading]);

  const flush = useRef(() => {});
  useEffect(() => {
    flush.current = () => {
      if (!accountId || !isOnline) return;
      const onSent = ({ groupId, sessionId }: QueueEntry) => {
        for (const queryKey of [["session", groupId, sessionId], ["group", groupId], ["groups"]]) {
          void queryClient.invalidateQueries({ queryKey });
        }
      };
      // `api` carries this account's own token, so these can't go out as anyone else.
      offlineQueue.flush(accountId, (entry) => sendEntry(api, entry), onSent).catch(() => undefined);
    };
  });

  useEffect(() => {
    if (!waitingIds || !isOnline || !accountId) return;
    flush.current();
    const timer = setInterval(() => flush.current(), RETRY_MS);
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") flush.current();
    });
    return () => {
      clearInterval(timer);
      subscription.remove();
    };
  }, [waitingIds, isOnline, accountId]);

  const refused = entries.filter(isRefused);
  const close = () => setSeenIds(new Set(refused.map(({ id }) => id)));

  return (
    <Dialog
      visible={refused.some(({ id }) => !seenIds.has(id))}
      onClose={close}
      title="Not saved"
      description="Relly couldn't save what you entered offline. Your scores are still on this phone."
    >
      <RefusedScoreList
        entries={refused}
        showSession
        onOpenSession={({ groupId, sessionId }) => {
          close();
          router.push({ pathname: "/g/[groupId]/sessions/[sessionId]", params: { groupId, sessionId } });
        }}
      />
    </Dialog>
  );
}
