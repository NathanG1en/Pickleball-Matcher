import { PostgresArea } from "@/lib/db/postgres-area";
import type { TournamentRepository } from "@/lib/domain/repositories";
import type { TournamentRecord } from "@/lib/domain/types";
import { type TournamentRow, mapTournament } from "@/lib/db/postgres-rows";

/** Tournaments in Postgres (#224). */
export class PostgresTournamentRepository extends PostgresArea implements TournamentRepository {
  async getTournament(tournamentId: string): Promise<TournamentRecord | null> {
    const rows = await this.query<TournamentRow[]>`
      select id, group_id, name, status, divisions, brackets, created_at, updated_at, format, team_data
      from tournaments
      where id = ${tournamentId}
    `;
    return rows[0] ? mapTournament(rows[0]) : null;
  }

  async listTournaments(groupId: string): Promise<readonly TournamentRecord[]> {
    const rows = await this.query<TournamentRow[]>`
      select id, group_id, name, status, divisions, brackets, created_at, updated_at, format, team_data
      from tournaments
      where group_id = ${groupId}
      order by created_at desc
    `;
    return rows.map(mapTournament);
  }

  async createTournament(tournament: TournamentRecord): Promise<void> {
    await this.query`
      insert into tournaments (
        id, group_id, name, status, divisions, brackets, created_at, updated_at, format, team_data
      ) values (
        ${tournament.id},
        ${tournament.groupId},
        ${tournament.name},
        ${tournament.status},
        ${JSON.stringify(tournament.divisions)},
        ${JSON.stringify(tournament.brackets)},
        ${tournament.createdAt},
        ${tournament.updatedAt},
        ${tournament.format ?? "bracket"},
        ${tournament.teamData ? JSON.stringify(tournament.teamData) : null}
      )
    `;
  }

  async updateTournament(tournament: TournamentRecord): Promise<void> {
    await this.query`
      update tournaments set
        name = ${tournament.name},
        status = ${tournament.status},
        divisions = ${JSON.stringify(tournament.divisions)},
        brackets = ${JSON.stringify(tournament.brackets)},
        format = ${tournament.format ?? "bracket"},
        team_data = ${tournament.teamData ? JSON.stringify(tournament.teamData) : null},
        updated_at = ${tournament.updatedAt}
      where id = ${tournament.id}
    `;
  }

  async deleteTournament(tournamentId: string, groupId: string): Promise<void> {
    await this.query`
      delete from tournaments
      where id = ${tournamentId} and group_id = ${groupId}
    `;
  }
}
