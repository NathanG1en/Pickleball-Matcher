import type {
  TournamentRecord,
} from "@/lib/domain/types";
import type { TournamentRepository } from "@/lib/domain/repositories";
import { InMemoryArea } from "./state";

/** In-memory tournaments and their brackets (#290), the test twin of the Postgres area. */
export class InMemoryTournamentRepository extends InMemoryArea implements TournamentRepository {
  async getTournament(tournamentId: string): Promise<TournamentRecord | null> {
    const found = this.state.tournaments.find((t) => t.id === tournamentId);
    return found ? structuredClone(found) : null;
  }

  async listTournaments(groupId: string): Promise<readonly TournamentRecord[]> {
    return structuredClone(
      this.state.tournaments
        .filter((t) => t.groupId === groupId)
        .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
    );
  }

  async createTournament(tournament: TournamentRecord): Promise<void> {
    this.state.tournaments.push(structuredClone(tournament));
    this.repository.writeCount += 1;
  }

  async updateTournament(tournament: TournamentRecord): Promise<void> {
    const idx = this.state.tournaments.findIndex((t) => t.id === tournament.id);
    if (idx !== -1) {
      this.state.tournaments[idx] = structuredClone(tournament);
      this.repository.writeCount += 1;
    }
  }

  async deleteTournament(tournamentId: string, groupId: string): Promise<void> {
    const idx = this.state.tournaments.findIndex((t) => t.id === tournamentId && t.groupId === groupId);
    if (idx !== -1) {
      this.state.tournaments.splice(idx, 1);
      this.repository.writeCount += 1;
    }
  }
}
