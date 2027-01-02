/** What a past session's summary shows: who played, the best duo and the closest games. */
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

export interface SummaryRound extends RoundParticipantSource {
  readonly matches: readonly (RoundParticipantSource["matches"][number] & {
    readonly id: string;
    readonly status: string;
    readonly team1Score: number | null;
    readonly team2Score: number | null;
  })[];
}

export interface SessionSummaryStats {
  readonly playerCount: number;
  readonly topDuo: { readonly label: string; readonly wins: number; readonly losses: number } | null;
  readonly closestMatches: readonly { readonly id: string; readonly label: string; readonly score: string }[];
}

export function summarizeSessionRounds(rounds: readonly SummaryRound[]): SessionSummaryStats {
  const uniquePlayers = new Set<string>();
  const duoStats = new Map<string, { label: string; wins: number; losses: number }>();
  const scoredMatches: { id: string; label: string; score: string; diff: number }[] = [];

  for (const round of rounds) {
    addRoundPlayersToSet(round, uniquePlayers);

    for (const m of round.matches) {

      if (m.status === "completed" && m.team1Score !== null && m.team2Score !== null) {
        const diff = Math.abs(m.team1Score - m.team2Score);
        const t1Label = m.team1Names.join(" / ") || "Team 1";
        const t2Label = m.team2Names.join(" / ") || "Team 2";
        scoredMatches.push({
          id: m.id,
          label: `${t1Label} vs ${t2Label}`,
          score: `${m.team1Score} – ${m.team2Score}`,
          diff,
        });

        const t1Won = m.team1Score > m.team2Score;
        const t2Won = m.team2Score > m.team1Score;

        const recordDuo = (names: readonly string[], won: boolean, lost: boolean) => {
          if (names.length < 2) return;
          const sorted = [...names].sort((a, b) => a.localeCompare(b));
          const key = sorted.join(" & ");
          const existing = duoStats.get(key) ?? { label: key, wins: 0, losses: 0 };
          if (won) existing.wins += 1;
          if (lost) existing.losses += 1;
          duoStats.set(key, existing);
        };

        recordDuo(m.team1Names, t1Won, t2Won);
        recordDuo(m.team2Names, t2Won, t1Won);
      }
    }
  }

  const sortedDuos = [...duoStats.values()].sort((a, b) => {
    if (b.wins !== a.wins) return b.wins - a.wins;
    if (a.losses !== b.losses) return a.losses - b.losses;
    return a.label.localeCompare(b.label);
  });

  const closestMatches = scoredMatches
    .sort((a, b) => a.diff - b.diff)
    .slice(0, 2)
    .map(({ id, label, score }) => ({ id, label, score }));

  return {
    playerCount: uniquePlayers.size,
    topDuo: sortedDuos[0] ?? null,
    closestMatches,
  };
}

export function formatCourtDuration(startedAt: string, endedAt: string | null): string {
  if (!endedAt) return "—";
  const ms = new Date(endedAt).getTime() - new Date(startedAt).getTime();
  if (!Number.isFinite(ms) || ms <= 0) return "—";
  const totalMinutes = Math.round(ms / 60000);
  if (totalMinutes < 60) {
    return `${totalMinutes}m`;
  }
  const hours = totalMinutes / 60;
  return `${hours.toFixed(1).replace(/\.0$/, "")}h`;
}
