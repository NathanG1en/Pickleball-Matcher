import type { TeamTournamentPair, TeamTournamentTeam } from "@relly/core/domain/tournament-types";

/** Team tournament setup: who is paired, and which team each pair and solo player is on. */

export type Pair = readonly [string, string];

export interface TeamDraft {
  readonly name: string;
  readonly color: string;
  readonly pairs: readonly Pair[];
  readonly soloPlayerIds: readonly string[];
}

export interface TeamSetup {
  readonly pairs: readonly Pair[];
  readonly teams: readonly TeamDraft[];
}

interface RatedPlayer {
  readonly id: string;
  readonly rating: number;
}

export const samePair = (a: Pair, b: Pair) => a[0] === b[0] && a[1] === b[1];

const withoutSolos = (team: TeamDraft, ids: readonly string[]): TeamDraft => ({
  ...team,
  soloPlayerIds: team.soloPlayerIds.filter((id) => !ids.includes(id)),
});

/** Locks pairs. Anyone already placed on a team alone comes off it, so the pair is placed together. */
export function addPairs(setup: TeamSetup, pairs: readonly Pair[]): TeamSetup {
  return {
    pairs: [...setup.pairs, ...pairs],
    teams: setup.teams.map((team) => withoutSolos(team, pairs.flat())),
  };
}

export function removePair(setup: TeamSetup, pair: Pair): TeamSetup {
  return {
    pairs: setup.pairs.filter((item) => !samePair(item, pair)),
    teams: setup.teams.map((team) => ({ ...team, pairs: team.pairs.filter((item) => !samePair(item, pair)) })),
  };
}

/** Takes a deselected player out of their pair and team. */
export function removePlayer(setup: TeamSetup, playerId: string): TeamSetup {
  const pair = setup.pairs.find((item) => item.includes(playerId));
  const rest = pair ? removePair(setup, pair) : setup;
  return { ...rest, teams: rest.teams.map((team) => withoutSolos(team, [playerId])) };
}

/** Pairs the unpaired players, strongest with next strongest, as "Auto-Pair Remaining" does on web. */
export function autoPairs(unpaired: readonly RatedPlayer[]): readonly Pair[] {
  const sorted = [...unpaired].sort((a, b) => b.rating - a.rating);
  const pairs: Pair[] = [];
  for (let i = 0; i + 1 < sorted.length; i += 2) pairs.push([sorted[i]!.id, sorted[i + 1]!.id]);
  return pairs;
}

export function movePair(setup: TeamSetup, pair: Pair, toTeam: number): TeamSetup {
  const teams = removePair(setup, pair).teams;
  return {
    pairs: setup.pairs,
    teams: teams.map((team, index) => (index === toTeam ? { ...team, pairs: [...team.pairs, pair] } : team)),
  };
}

export function moveSolo(setup: TeamSetup, playerId: string, toTeam: number): TeamSetup {
  return {
    ...setup,
    teams: setup.teams.map((team, index) => {
      const rest = withoutSolos(team, [playerId]);
      return index === toTeam ? { ...rest, soloPlayerIds: [...rest.soloPlayerIds, playerId] } : rest;
    }),
  };
}

/** Puts `autoBalanceTeams`' result on the teams, keeping the names already typed. */
export function applyBalance(
  setup: TeamSetup,
  balanced: { readonly teams: readonly TeamTournamentTeam[]; readonly pairs: readonly TeamTournamentPair[] },
): TeamSetup {
  const pairById = new Map(balanced.pairs.map((pair) => [pair.id, [pair.player1Id, pair.player2Id] as Pair]));
  return {
    pairs: setup.pairs,
    teams: setup.teams.map((team, index) => ({
      ...team,
      pairs: (balanced.teams[index]?.pairIds ?? []).map((id) => pairById.get(id)!),
      soloPlayerIds: balanced.teams[index]?.soloPlayerIds ?? [],
    })),
  };
}

export const teamPlayerIds = (team: TeamDraft): readonly string[] => [...team.pairs.flat(), ...team.soloPlayerIds];

/** True once every selected player is on a team. Otherwise creating balances the teams first. */
export function everyonePlaced(setup: TeamSetup, selectedCount: number): boolean {
  return setup.teams.flatMap(teamPlayerIds).length === selectedCount;
}
