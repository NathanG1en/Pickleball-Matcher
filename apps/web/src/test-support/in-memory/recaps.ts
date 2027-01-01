import type {
  GroupRecapMatch,
  PlayerRecapMatch,
  PlayerRecapParticipant,
  PlayerSessionHistoryRecord,
} from "@/lib/domain/types";
import type { RecapQueries } from "@/lib/domain/repositories";
import { InMemoryArea } from "./state";

/** In-memory read-only history and recap queries (#290), the test twin of the Postgres area. */
export class InMemoryRecapQueries extends InMemoryArea implements RecapQueries {
  async listPlayerSessionHistory(accountId: string): Promise<readonly PlayerSessionHistoryRecord[]> {
    const memberships = this.state.players.filter((player) => player.accountId === accountId);
    const account = this.state.playerAccounts.find(item => item.id === accountId);
    const memberIds = new Set(memberships.map(player => player.id));
    const games = this.games;
    const ratingHistory = this.state.matchPlayers.flatMap(member => {
      const match = games.find(item => item.id === member.matchId);
      return memberIds.has(member.playerId) && member.ratingAfter != null && match?.status === "completed" && match.rated !== false && match.completedAt
        ? [{ rating: member.ratingAfter, completedAt: match.completedAt, matchId: match.id }]
        : [];
    }).toSorted((a, b) => b.completedAt.getTime() - a.completedAt.getTime() || b.matchId.localeCompare(a.matchId));
    const history: PlayerSessionHistoryRecord[] = [];
    for (const player of memberships) {
      const group = this.state.groups.find((item) => item.id === player.groupId);
      const sessionIds = new Set<string>();
      for (const entry of this.state.attendance.filter((entry) => entry.playerId === player.id)) {
        sessionIds.add(entry.sessionId);
      }
      for (const matchPlayer of this.state.matchPlayers.filter((mp) => mp.playerId === player.id)) {
        const match = games.find((m) => m.id === matchPlayer.matchId);
        if (match?.sessionId) sessionIds.add(match.sessionId);
      }
      for (const sId of sessionIds) {
        const session = this.state.sessions.find((item) => item.id === sId);
        if (!session || !group) continue;
        const matchIds = new Set(games.filter((match) => match.sessionId === session.id && match.status === "completed").map((match) => match.id));
        let wins = 0;
        let losses = 0;
        const prior = ratingHistory.find(item => item.completedAt.getTime() <= session.startedAt.getTime());
        let rating = prior?.rating ?? account?.initialRating ?? player.initialRating;
        const playerMatches = this.state.matchPlayers
          .filter((membership) => membership.playerId === player.id && matchIds.has(membership.matchId))
          .sort((first, second) => (games.find((match) => match.id === first.matchId)?.completedAt?.getTime() ?? 0) - (games.find((match) => match.id === second.matchId)?.completedAt?.getTime() ?? 0) || first.matchId.localeCompare(second.matchId));
        for (const matchPlayer of playerMatches) {
          const match = games.find((item) => item.id === matchPlayer.matchId);
          if (!match || match.team1Score === null || match.team2Score === null) continue;
          if (match.rated !== false) {
            const won = (matchPlayer.team === 1 && match.team1Score > match.team2Score) || (matchPlayer.team === 2 && match.team2Score > match.team1Score);
            if (won) wins += 1;
            else losses += 1;
            if (matchPlayer.ratingAfter != null) rating = matchPlayer.ratingAfter;
          }
        }
        history.push({
          sessionId: session.id,
          groupId: group.id,
          groupName: group.name,
          startedAt: session.startedAt,
          wins,
          losses,
          rating,
          type: session.type ?? "regular",
          sessionName: session.name ?? null,
        });
      }
    }
    return history.sort((first, second) => second.startedAt.getTime() - first.startedAt.getTime());
  }

  async listPlayerRecapMatches(accountId: string, year: number): Promise<readonly PlayerRecapMatch[]> {
    const yearStart = Date.UTC(year, 0, 1, 0, 0, 0, 0);
    const yearEnd = Date.UTC(year + 1, 0, 1, 0, 0, 0, 0);
    const playerIds = new Set(this.state.players.filter((p) => p.accountId === accountId).map((p) => p.id));
    if (playerIds.size === 0) return [];

    const results: PlayerRecapMatch[] = [];
    const games = this.games;
    for (const mpSelf of this.state.matchPlayers) {
      if (!playerIds.has(mpSelf.playerId)) continue;
      const match = games.find((m) => m.id === mpSelf.matchId);
      if (!match || match.status !== "completed" || match.team1Score === null || match.team2Score === null) continue;
      const session = this.state.sessions.find((s) => s.id === match.sessionId);
      if (!session) continue;
      const group = this.state.groups.find((g) => g.id === session.groupId);
      if (!group) continue;
      const completedAt = match.completedAt ?? session.startedAt;
      const time = completedAt.getTime();
      if (time < yearStart || time >= yearEnd) continue;

      const participants: PlayerRecapParticipant[] = this.state.matchPlayers
        .filter((mp) => mp.matchId === match.id)
        .map((mp) => {
          const player = this.state.players.find((p) => p.id === mp.playerId);
          const account = player?.accountId
            ? this.state.playerAccounts.find((a) => a.id === player.accountId)
            : undefined;
          return {
            playerId: mp.playerId,
            accountId: player?.accountId ?? null,
            name: account?.name ?? player?.name ?? "Unknown Player",
            username: account?.username ?? null,
            avatarColor: account?.avatarColor ?? null,
            avatarIcon: account?.avatarIcon ?? null,
            team: mp.team,
            ratingBefore: mp.ratingBefore,
            ratingAfter: mp.ratingAfter,
          };
        })
        .sort((a, b) => a.team - b.team || a.playerId.localeCompare(b.playerId));

      results.push({
        matchId: match.id,
        sessionId: session.id,
        groupId: group.id,
        groupName: group.name,
        completedAt,
        rated: match.rated !== false,
        playerTeam: mpSelf.team,
        team1Score: match.team1Score,
        team2Score: match.team2Score,
        ratingBefore: mpSelf.ratingBefore,
        ratingAfter: mpSelf.ratingAfter,
        participants,
      });
    }

    return results.sort((a, b) => a.completedAt.getTime() - b.completedAt.getTime() || a.matchId.localeCompare(b.matchId));
  }

  async listGroupRecapMatches(groupId: string, year: number): Promise<readonly GroupRecapMatch[]> {
    const yearStart = Date.UTC(year, 0, 1, 0, 0, 0, 0);
    const yearEnd = Date.UTC(year + 1, 0, 1, 0, 0, 0, 0);
    const results: GroupRecapMatch[] = [];

    for (const match of this.games) {
      if (match.status !== "completed" || match.team1Score === null || match.team2Score === null) continue;
      const session = this.state.sessions.find((s) => s.id === match.sessionId);
      if (!session || session.groupId !== groupId) continue;
      const completedAt = match.completedAt ?? session.startedAt;
      const time = completedAt.getTime();
      if (time < yearStart || time >= yearEnd) continue;

      const participants: PlayerRecapParticipant[] = this.state.matchPlayers
        .filter((mp) => mp.matchId === match.id)
        .map((mp) => {
          const player = this.state.players.find((p) => p.id === mp.playerId);
          const account = player?.accountId
            ? this.state.playerAccounts.find((a) => a.id === player.accountId)
            : undefined;
          return {
            playerId: mp.playerId,
            accountId: player?.accountId ?? null,
            name: account?.name ?? player?.name ?? "Unknown Player",
            username: account?.username ?? null,
            avatarColor: account?.avatarColor ?? null,
            avatarIcon: account?.avatarIcon ?? null,
            team: mp.team,
            ratingBefore: mp.ratingBefore,
            ratingAfter: mp.ratingAfter,
          };
        })
        .sort((a, b) => a.team - b.team || a.playerId.localeCompare(b.playerId));

      results.push({
        matchId: match.id,
        groupId,
        completedAt,
        rated: match.rated !== false,
        team1Score: match.team1Score,
        team2Score: match.team2Score,
        participants,
      });
    }

    return results.sort((a, b) => a.completedAt.getTime() - b.completedAt.getTime() || a.matchId.localeCompare(b.matchId));
  }
}
