import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";

import { isStaleSessionError } from "@relly/core/sessions/stale-session";

/** The message to show for a failed call: the server's own words, or the fallback. */
export function errorMessage(error: unknown, fallback: string): string {
  return error instanceof Error && error.name === "ApiClientError" ? error.message : fallback;
}

/**
 * Runs one change to the live session at a time, then loads the session again so the screen shows
 * what the server kept. A change refused because the session moved on reloads it and says so.
 */
export function useSessionWrites(groupId: string, sessionId: string) {
  const queryClient = useQueryClient();
  const busy = useRef(false);
  const [isPending, setIsPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 3_000);
    return () => clearTimeout(timer);
  }, [toast]);

  const refresh = async () => {
    void queryClient.invalidateQueries({ queryKey: ["group", groupId] });
    void queryClient.invalidateQueries({ queryKey: ["groups"] });
    await queryClient.invalidateQueries({ queryKey: ["session", groupId, sessionId] });
  };

  const report = async (failure: unknown, fallback: string) => {
    const message = errorMessage(failure, fallback);
    if (!isStaleSessionError(message)) {
      setError(message);
      return;
    }
    if (/out of date/i.test(message)) {
      setError(`${message.replace(/ Refresh the lineup before starting\.$/, "")} The lineup has been updated, so check it and try again.`);
    } else {
      setToast("Session updated — syncing latest changes…");
    }
    await refresh();
  };

  /** Resolves to whether the change was saved. */
  const run = async (work: () => Promise<unknown>, fallback: string): Promise<boolean> => {
    if (busy.current) return false;
    busy.current = true;
    setIsPending(true);
    setError(null);
    try {
      await queryClient.cancelQueries({ queryKey: ["session", groupId, sessionId] });
      await work();
      await refresh();
      return true;
    } catch (failure) {
      await report(failure, fallback);
      return false;
    } finally {
      busy.current = false;
      setIsPending(false);
    }
  };

  return { isPending, error, setError, toast, setToast, run, refresh, report };
}

export type SessionWrites = ReturnType<typeof useSessionWrites>;
