import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";

import { useAuth } from "@/lib/auth-context";

const byName = (a: { readonly name: string }, b: { readonly name: string }) =>
  a.name.localeCompare(b.name, undefined, { sensitivity: "base" });

/**
 * The group's roster and who is ticked to play. Everyone starts ticked, and so does a guest
 * added along the way, so this keeps the players who were unticked.
 */
export function useTournamentRoster(groupId: string) {
  const { api } = useAuth();
  const queryClient = useQueryClient();
  const query = useQuery({
    queryKey: ["group", groupId],
    queryFn: () => api.groups.get(groupId),
    enabled: Boolean(groupId),
  });
  const [unticked, setUnticked] = useState<ReadonlySet<string>>(new Set());

  const roster = query.data?.roster;
  const players = useMemo(() => [...(roster ?? [])].sort(byName), [roster]);
  const selected = useMemo(() => players.filter((player) => !unticked.has(player.id)), [players, unticked]);

  return {
    query,
    players,
    selected,
    isSelected: (id: string) => !unticked.has(id),
    toggle: (id: string) =>
      setUnticked((old) => {
        const next = new Set(old);
        if (!next.delete(id)) next.add(id);
        return next;
      }),
    selectAll: () => setUnticked(new Set()),
    clear: () => setUnticked(new Set(players.map((player) => player.id))),
    addGuest: async (input: { name: string; gender: "male" | "female"; initialRating: number }) => {
      await api.groups.addPlayer(groupId, input);
      await queryClient.invalidateQueries({ queryKey: ["group", groupId] });
    },
  };
}

export type TournamentRoster = ReturnType<typeof useTournamentRoster>;
