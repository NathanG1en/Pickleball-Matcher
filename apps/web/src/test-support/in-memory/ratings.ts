import { updateSynergyState } from "@/lib/synergy/calculator";
import { accountCompetitorId, competitorKey, guestCompetitorId } from "@/lib/domain/competitor";
import type {
  PlayerSynergyRecord,
  PairMatchSynergyResult,
  PlayerRecord,
  RatingSnapshot,
  ReplayMatch,
} from "@/lib/domain/types";
import type { RatingRepository } from "@/lib/domain/repositories";
import { InMemoryArea } from "./state";

/** In-memory ratings and chemistry (#290), the test twin of the Postgres area. */
export class InMemoryRatingRepository extends InMemoryArea implements RatingRepository {
  async listReplayMatches(groupId?: string): Promise<readonly ReplayMatch[]> {
    const sessions = new Map(
      this.state.sessions
        .filter((session) => !groupId || session.groupId === groupId)
        .map((session) => [session.id, session]),
    );
    const rounds = new Map(this.state.rounds.map((round) => [round.id, round]));
    const actual = this.games.flatMap((match): ReplayMatch[] => {
      if (match.rated === false || match.status === "pending" || !match.completedAt) return [];
      const session = match.sessionId ? sessions.get(match.sessionId) : undefined;
      if (!session) return [];
      const round = match.roundId ? rounds.get(match.roundId) : undefined;
      const members = this.state.matchPlayers.filter((item) => item.matchId === match.id);
      const team1 = members.filter((item) => item.team === 1).map((item) => item.playerId);
      const team2 = members.filter((item) => item.team === 2).map((item) => item.playerId);
      if (team1.length !== 2 || team2.length !== 2) return [];
      return [
        {
          id: match.id,
          groupId: session.groupId,
          synergyEligible: round?.status === "completed" || session.type === "open_play",
          status: match.status,
          completedAt: match.completedAt,
          team1: [team1[0], team1[1]],
          team2: [team2[0], team2[1]],
          team1Score: match.team1Score ?? 0,
          team2Score: match.team2Score ?? 0,
        },
      ];
    });
    return [
      ...this.state.replayMatches.filter((match) => !groupId || match.groupId === groupId),
      ...actual,
    ];
  }

  async replaceRatingState(
    groupId: string,
    players: readonly (Pick<PlayerRecord, "id" | "rating" | "ratedGamesPlayed"> & {
      accountId?: string | null;
      guestAccountId?: string | null;
    })[],
    snapshots: ReadonlyMap<string, readonly RatingSnapshot[]>,
  ) {
    // Each stored row resolves to its competitor; the last value given for one wins.
    const stored = new Map(this.state.players.map((player) => [player.id, player]));
    const desired = new Map<string, Pick<PlayerRecord, "rating" | "ratedGamesPlayed">>();
    for (const player of players) {
      const row = stored.get(player.id);
      if (row) desired.set(competitorKey(row), player);
    }
    const apply = <T extends object>(record: T, key: string): T => {
      const updated = desired.get(key);
      return updated ? { ...record, rating: updated.rating, ratedGamesPlayed: updated.ratedGamesPlayed } : record;
    };
    this.state.playerAccounts = this.state.playerAccounts.map((account) => apply(account, accountCompetitorId(account.id)));
    this.state.guestAccounts = this.state.guestAccounts.map((guest) => apply(guest, guestCompetitorId(guest.id)));
    this.state.players = this.state.players.map((player) => apply(player, competitorKey(player)));
    this.state.ratingSnapshots = new Map(snapshots);
    this.state.matchPlayers = this.state.matchPlayers.map((item) => {
      const snapshot = snapshots.get(item.matchId)?.find((entry) => entry.playerId === item.playerId);
      return snapshot
        ? { ...item, ratingBefore: snapshot.ratingBefore, ratingAfter: snapshot.ratingAfter }
        : { ...item, ratingBefore: null, ratingAfter: null };
    });
    this.repository.writeCount += 1;
  }

  async lockSynergyState(): Promise<void> { /* Test adapter has no database locks; concurrency is covered against Postgres. */ }

  async replaceSynergyState(records: readonly PlayerSynergyRecord[]): Promise<void> {
    this.state.synergies = structuredClone([...records]);
    this.repository.writeCount += 1;
  }

  async listPairSynergies(accountIds: readonly string[]): Promise<readonly PlayerSynergyRecord[]> {
    const accounts = new Set(accountIds);
    return this.state.synergies.filter((pair) => accounts.has(pair.accountId1) && accounts.has(pair.accountId2));
  }

  async getPairSynergy(accountIdA: string, accountIdB: string): Promise<PlayerSynergyRecord | null> {
    if (accountIdA === accountIdB) return null;
    const [first, second] = accountIdA < accountIdB ? [accountIdA, accountIdB] : [accountIdB, accountIdA];
    return this.state.synergies.find((s) => s.accountId1 === first && s.accountId2 === second) ?? null;
  }

  async getBestPartner(accountId: string): Promise<{ partnerAccountId: string; username: string; synergyScore: number; matchesPlayed: number } | null> {
    const eligible = this.state.synergies.filter(
      (s) => (s.accountId1 === accountId || s.accountId2 === accountId) && s.matchesPlayed >= 1
    );
    if (eligible.length === 0) return null;
    eligible.sort((a, b) => b.synergyScore - a.synergyScore || b.matchesPlayed - a.matchesPlayed);
    const best = eligible[0];
    const partnerId = best.accountId1 === accountId ? best.accountId2 : best.accountId1;
    const partnerAcc = this.state.playerAccounts.find((a) => a.id === partnerId);
    if (!partnerAcc) return null;
    return {
      partnerAccountId: partnerId,
      username: partnerAcc.username,
      synergyScore: best.synergyScore,
      matchesPlayed: best.matchesPlayed,
    };
  }

  async recordMatchesSynergy(pairResults: readonly PairMatchSynergyResult[]): Promise<void> {
    for (const pair of pairResults) {
      if (pair.accountIdA === pair.accountIdB) continue;
      const [first, second] = pair.accountIdA < pair.accountIdB ? [pair.accountIdA, pair.accountIdB] : [pair.accountIdB, pair.accountIdA];
      const existing = this.state.synergies.find((s) => s.accountId1 === first && s.accountId2 === second);
      const updated = updateSynergyState(
        existing
          ? {
              matchesPlayed: existing.matchesPlayed,
              wins: existing.wins,
              weightSum: existing.weightSum,
              contributionSum: existing.contributionSum,
              weightSqSum: existing.weightSqSum,
            }
          : null,
        {
          won: pair.won,
          expectedWinProbability: pair.expectedWinProbability,
          ownScore: pair.ownScore,
          opponentScore: pair.opponentScore,
        }
      );

      const record: PlayerSynergyRecord = {
        accountId1: first,
        accountId2: second,
        matchesPlayed: updated.matchesPlayed,
        wins: updated.wins,
        synergyScore: updated.synergyScore,
        weightSum: updated.weightSum,
        contributionSum: updated.contributionSum,
        weightSqSum: updated.weightSqSum,
        updatedAt: new Date(),
      };

      if (existing) {
        const index = this.state.synergies.indexOf(existing);
        this.state.synergies[index] = record;
      } else {
        this.state.synergies.push(record);
      }
    }
    this.repository.writeCount += 1;
  }
}
