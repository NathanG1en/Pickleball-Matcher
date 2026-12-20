export interface RoundParticipantSource {
  readonly sittingPlayerIds?: readonly string[];
  readonly sittingNames: readonly string[];
  readonly matches: readonly {
    readonly team1PlayerIds?: readonly string[];
    readonly team1Names: readonly string[];
    readonly team2PlayerIds?: readonly string[];
    readonly team2Names: readonly string[];
  }[];
}

export function addRoundPlayersToSet(round: RoundParticipantSource, target: Set<string>) {
  for (const idOrName of round.sittingPlayerIds ?? round.sittingNames) {
    target.add(idOrName);
  }
  for (const m of round.matches) {
    for (const idOrName of m.team1PlayerIds ?? m.team1Names) {
      target.add(idOrName);
    }
    for (const idOrName of m.team2PlayerIds ?? m.team2Names) {
      target.add(idOrName);
    }
  }
}
