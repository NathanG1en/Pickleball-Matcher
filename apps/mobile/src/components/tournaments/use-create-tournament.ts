import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { useState } from "react";

import { ApiClientError, type ApiTournament, type RellyApiClient } from "@relly/api-client";
import { useAuth } from "@/lib/auth-context";

/** Creates a tournament, then opens it in place of the form. */
export function useCreateTournament(groupId: string) {
  const { api } = useAuth();
  const router = useRouter();
  const queryClient = useQueryClient();
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function create(
    send: (api: RellyApiClient["tournaments"], groupId: string) => Promise<{ readonly tournament: ApiTournament }>,
  ) {
    setCreating(true);
    setError(null);
    try {
      const { tournament } = await send(api.tournaments, groupId);
      void queryClient.invalidateQueries({ queryKey: ["group-tournaments", groupId] });
      router.replace(`/g/${groupId}/tournaments/${tournament.id}`);
    } catch (err) {
      setError(
        err instanceof ApiClientError ? err.message : "An unexpected error occurred while creating the tournament.",
      );
      setCreating(false);
    }
  }

  return { create, creating, error, setError };
}

export type CreateTournament = ReturnType<typeof useCreateTournament>;
