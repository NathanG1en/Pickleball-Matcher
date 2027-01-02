import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";

import { ApiClientError, type ApiTournament, type RellyApiClient, type TournamentDetailResponse } from "@relly/api-client";
import { useAuth } from "@/lib/auth-context";

type TournamentsApi = RellyApiClient["tournaments"];

/**
 * Saves changes to one tournament and shows the updated copy the server sends back. `save`
 * resolves to that copy, or null after reporting why it failed.
 */
export function useTournamentChanges(tournament: ApiTournament) {
  const { api } = useAuth();
  const queryClient = useQueryClient();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { id, groupId } = tournament;

  async function save(
    change: (tournaments: TournamentsApi) => Promise<{ readonly tournament: ApiTournament }>,
    fallback: string,
    onError: (message: string) => void = setError,
  ): Promise<ApiTournament | null> {
    if (pending) return null;
    setPending(true);
    setError(null);
    const detailKey = ["tournament", groupId, id];
    try {
      const saved = (await change(api.tournaments)).tournament;
      queryClient.setQueryData<TournamentDetailResponse>(detailKey, (old) => old && { ...old, tournament: saved });
      void queryClient.invalidateQueries({ queryKey: ["group-tournaments", groupId] });
      return saved;
    } catch (err) {
      onError(err instanceof ApiClientError ? err.message : fallback);
      // An edit made in several steps may have saved some of them.
      void queryClient.invalidateQueries({ queryKey: detailKey });
      return null;
    } finally {
      setPending(false);
    }
  }

  return { save, pending, error, setError };
}
