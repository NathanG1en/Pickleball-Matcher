import { useMemo } from "react";
import { useQueryClient } from "@tanstack/react-query";

import { ApiClientError, type SessionSnapshotResponse } from "@relly/api-client";
import { formatDupr, type PlayerRecord } from "@relly/core";

export type SessionSnapshot = SessionSnapshotResponse;

/** A player as sessions show them. The server leaves out a rating the viewer may not see. */
export interface SessionPlayer extends PlayerRecord {
  readonly ratingHidden: boolean;
}

export function toSessionPlayer(player: SessionSnapshot["players"][number]): SessionPlayer {
  return {
    ...player,
    rating: player.rating ?? 0,
    initialRating: player.initialRating ?? 0,
    ratingHidden: player.rating === null,
  };
}

export const visibleRating = (player: SessionPlayer) => (player.ratingHidden ? null : formatDupr(player.rating));

export function requestError(error: unknown, fallback: string): string {
  return error instanceof ApiClientError ? error.message : fallback;
}

export function formatTime(date: Date | string): string {
  return new Date(date).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
}

export function formatLongDate(date: Date | string): string {
  return new Date(date).toLocaleDateString(undefined, {
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric",
  });
}

/** The cached snapshot the session screen shows: change it at once, or load it again. */
export function useSessionCache(groupId: string, sessionId: string) {
  const queryClient = useQueryClient();
  return useMemo(() => {
    const queryKey = ["session", groupId, sessionId];
    return {
      /** Applies a change now. A poll already on its way is dropped so it can't undo it. */
      patch: async (update: (data: SessionSnapshot) => SessionSnapshot) => {
        await queryClient.cancelQueries({ queryKey });
        queryClient.setQueryData<SessionSnapshot>(queryKey, (data) => (data ? update(data) : data));
      },
      refresh: () =>
        Promise.all([
          queryClient.invalidateQueries({ queryKey }),
          queryClient.invalidateQueries({ queryKey: ["group", groupId] }),
          queryClient.invalidateQueries({ queryKey: ["groups"] }),
        ]),
      /** After deleting the session: only the lists it was in still need loading. */
      forget: () =>
        Promise.all([
          queryClient.invalidateQueries({ queryKey: ["group", groupId] }),
          queryClient.invalidateQueries({ queryKey: ["groups"] }),
        ]),
    };
  }, [queryClient, groupId, sessionId]);
}

export type SessionCache = ReturnType<typeof useSessionCache>;
