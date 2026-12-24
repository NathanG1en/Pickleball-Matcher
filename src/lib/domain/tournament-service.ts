import type { z } from "zod";

import { invalid, notFound } from "@/lib/domain/errors";
import type { GroupRepository, TournamentRepository, Transactional } from "@/lib/domain/repositories";
import type {
  TeamTournamentLine,
  TeamTournamentPair,
  TeamTournamentTeam,
  TournamentBracket,
  TournamentRecord,
} from "@/lib/domain/types";
import { TOURNAMENT_DIVISION_LABELS } from "@/lib/domain/types";
import {
  MIN_DIVISION_ENTRANTS,
  createParticipantsForDivision,
  generateBracket,
  reshuffleBracketMatchups,
  setMatchWinner,
  swapParticipants,
  updateMatchParticipant,
} from "@/lib/tournament/bracket";
import { generateDefaultLines } from "@/lib/tournament/team-tournament";
import type {
  addTeamTournamentLineSchema,
  createTeamTournamentSchema,
  createTournamentSchema,
  editParticipantSlotSchema,
  swapTournamentSlotsSchema,
  updateTeamTournamentLineSchema,
  updateTournamentMatchSchema,
} from "@/lib/validation/tournament";

/**
 * Tournament use cases (#299): creating bracket and team tournaments, recording bracket and
 * line results, editing slots, renaming and changing status. Server actions in
 * app/actions/tournaments.ts parse input, check the organizer and refresh pages; the rules
 * live here.
 *
 * Refusals throw DomainError (#289) with the messages the actions have always shown. Each
 * change reads and writes the tournament in one transaction.
 */

/** The repository steps tournaments need: their own table plus the roster. */
export type TournamentServiceRepository = Transactional<
  TournamentRepository & Pick<GroupRepository, "listPlayers" | "updatePlayer">
>;

export interface TournamentServiceDependencies {
  now(): Date;
  /** A new id: `prefix_` followed by `length` random characters, such as `tr_…`. */
  nextId(prefix: string, length: number): string;
}

export type CreateTournamentInput = z.output<typeof createTournamentSchema>;
export type CreateTeamTournamentInput = z.output<typeof createTeamTournamentSchema>;
export type TournamentMatchUpdate = z.output<typeof updateTournamentMatchSchema>;
export type TournamentSlotSwap = z.output<typeof swapTournamentSlotsSchema>;
export type TournamentSlotEdit = z.output<typeof editParticipantSlotSchema>;
export type TeamTournamentLineUpdate = z.output<typeof updateTeamTournamentLineSchema>;
export type NewTeamTournamentLine = z.output<typeof addTeamTournamentLineSchema>;

/** Names one tournament in a group. */
export interface TournamentRef {
  readonly groupId: string;
  readonly tournamentId: string;
}

type Division = CreateTournamentInput["divisions"][number];

const TOURNAMENT_NOT_FOUND = "Tournament not found";
const TEAM_TOURNAMENT_NOT_FOUND = "Team tournament not found";
const BRACKET_NOT_FOUND = "Division bracket not found";

export class TournamentService {
  constructor(
    private readonly repository: TournamentServiceRepository,
    private readonly dependencies: TournamentServiceDependencies,
  ) {}

  /**
   * Creates a bracket tournament from the selected players. Gender overrides are saved to the
   * roster with the tournament (#225), so a refused create changes nothing.
   */
  async create(input: CreateTournamentInput): Promise<TournamentRecord> {
    const { groupId, name, divisions, playerIds, playerGenders } = input;
    return this.repository.transaction(async (repository) => {
      const genderUpdates: { id: string; gender: NonNullable<typeof playerGenders>[string] }[] = [];
      const allPlayers = (await repository.listPlayers(groupId, { includeInactive: false })).map((p) => {
        const gender = playerGenders?.[p.id];
        if (gender === undefined || p.gender === gender) return p;
        genderUpdates.push({ id: p.id, gender });
        return { ...p, gender };
      });
      const selectedPlayers = allPlayers.filter((p) => playerIds.includes(p.id));
      if (selectedPlayers.length < 2) invalid("At least 2 players are required to create a tournament.");

      const brackets: Record<string, TournamentBracket> = {};
      for (const division of divisions) {
        const participants = createParticipantsForDivision(division, selectedPlayers);
        if (participants.length < MIN_DIVISION_ENTRANTS) {
          invalid(
            `${TOURNAMENT_DIVISION_LABELS[division]} needs at least ${MIN_DIVISION_ENTRANTS} eligible entrants. Set player genders on the roster or remove that division.`,
          );
        }
        brackets[division] = generateBracket(division, participants, { randomize: true });
      }

      const now = this.dependencies.now();
      const tournament: TournamentRecord = {
        id: this.dependencies.nextId("tr", 12),
        groupId,
        name,
        status: "active",
        divisions,
        brackets,
        createdAt: now,
        updatedAt: now,
      };
      for (const update of genderUpdates) {
        await repository.updatePlayer({ id: update.id, groupId, gender: update.gender });
      }
      await repository.createTournament(tournament);
      return tournament;
    });
  }

  /** Records a bracket match winner and score; the winner moves on to the next match. */
  recordMatch(input: TournamentMatchUpdate): Promise<TournamentRecord> {
    const { matchId, winnerId, score1, score2 } = input;
    const scores = score1 !== undefined || score2 !== undefined
      ? { score1: score1 ?? null, score2: score2 ?? null }
      : undefined;
    return this.changeBracket(input, input.division, (bracket) => setMatchWinner(bracket, matchId, winnerId ?? null, scores));
  }

  /** Swaps two entrants between bracket slots. */
  swapSlots(input: TournamentSlotSwap): Promise<TournamentRecord> {
    const { match1Id, slot1, match2Id, slot2 } = input;
    return this.changeBracket(input, input.division, (bracket) => swapParticipants(bracket, match1Id, slot1, match2Id, slot2));
  }

  /** Puts a different entrant in one bracket slot. */
  editSlot(input: TournamentSlotEdit): Promise<TournamentRecord> {
    const { matchId, slot, newParticipantId } = input;
    return this.changeBracket(input, input.division, (bracket) => updateMatchParticipant(bracket, matchId, slot, newParticipantId));
  }

  /** Draws a division's first-round matchups again. */
  reshuffleDivision(ref: TournamentRef, division: Division): Promise<TournamentRecord> {
    return this.changeBracket(ref, division, reshuffleBracketMatchups);
  }

  rename(ref: TournamentRef, name: string): Promise<TournamentRecord> {
    return this.change(ref, TOURNAMENT_NOT_FOUND, (tournament) => ({ ...tournament, name }));
  }

  setStatus(ref: TournamentRef, status: TournamentRecord["status"]): Promise<TournamentRecord> {
    return this.change(ref, TOURNAMENT_NOT_FOUND, (tournament) => ({ ...tournament, status }));
  }

  delete(ref: TournamentRef): Promise<void> {
    return this.repository.deleteTournament(ref.tournamentId, ref.groupId);
  }

  /** Creates a team dual meet from pre-formed pairs, with the default match lines. */
  async createTeamTournament(input: CreateTeamTournamentInput): Promise<TournamentRecord> {
    const { groupId, name, teams: inputTeams, scoringType } = input;
    const pairs: TeamTournamentPair[] = [];
    const teams: TeamTournamentTeam[] = inputTeams.map((team, index) => {
      const pairIds = team.pairPlayerIds.map(([player1Id, player2Id]) => {
        const id = this.dependencies.nextId("pair", 8);
        pairs.push({ id, player1Id, player2Id });
        return id;
      });
      return { id: `team_${index + 1}`, name: team.name, color: team.color, pairIds, soloPlayerIds: team.soloPlayerIds };
    });

    const now = this.dependencies.now();
    const tournament: TournamentRecord = {
      id: this.dependencies.nextId("tr", 12),
      groupId,
      name,
      status: "active",
      format: "team_dual",
      divisions: [],
      brackets: {},
      teamData: { pairs, teams, lines: generateDefaultLines(teams, pairs), format: "dual_meet", scoringType },
      createdAt: now,
      updatedAt: now,
    };
    await this.repository.createTournament(tournament);
    return tournament;
  }

  /** Records a team line's scores (and line-up); both scores complete it, one marks it in progress. */
  updateTeamLine(input: TeamTournamentLineUpdate): Promise<TournamentRecord> {
    const { lineId, team1Score, team2Score, team1PlayerIds, team2PlayerIds } = input;
    const isCompleted = team1Score !== null && team2Score !== null;
    const status: TeamTournamentLine["status"] = isCompleted
      ? "completed"
      : team1Score !== null || team2Score !== null
        ? "in_progress"
        : "pending";
    return this.changeTeamData(input, (teamData) => ({
      ...teamData,
      lines: teamData.lines.map((line) => line.id !== lineId ? line : {
        ...line,
        team1Score,
        team2Score,
        team1PlayerIds: team1PlayerIds ?? line.team1PlayerIds,
        team2PlayerIds: team2PlayerIds ?? line.team2PlayerIds,
        status,
      }),
    }));
  }

  /** Adds a match line, such as a tiebreaker, after the existing ones. */
  addTeamLine(input: NewTeamTournamentLine): Promise<TournamentRecord> {
    const { name, type, team1PlayerIds, team2PlayerIds } = input;
    return this.changeTeamData(input, (teamData) => ({
      ...teamData,
      lines: [...teamData.lines, {
        id: this.dependencies.nextId("line", 8),
        lineNumber: teamData.lines.length + 1,
        name,
        type,
        team1PlayerIds,
        team2PlayerIds,
        team1Score: null,
        team2Score: null,
        status: "pending",
      }],
    }));
  }

  private changeBracket(
    ref: TournamentRef,
    division: Division,
    edit: (bracket: TournamentBracket) => TournamentBracket,
  ): Promise<TournamentRecord> {
    return this.change(ref, TOURNAMENT_NOT_FOUND, (tournament) => {
      const bracket = tournament.brackets[division];
      if (!bracket) notFound(BRACKET_NOT_FOUND);
      return { ...tournament, brackets: { ...tournament.brackets, [division]: edit(bracket) } };
    });
  }

  private changeTeamData(
    ref: TournamentRef,
    edit: (teamData: NonNullable<TournamentRecord["teamData"]>) => NonNullable<TournamentRecord["teamData"]>,
  ): Promise<TournamentRecord> {
    return this.change(ref, TEAM_TOURNAMENT_NOT_FOUND, (tournament) => {
      if (!tournament.teamData) notFound(TEAM_TOURNAMENT_NOT_FOUND);
      return { ...tournament, teamData: edit(tournament.teamData) };
    });
  }

  /** Loads the group's tournament, applies `edit` and saves it, stamping `updatedAt`. */
  private change(
    ref: TournamentRef,
    missing: string,
    edit: (tournament: TournamentRecord) => TournamentRecord,
  ): Promise<TournamentRecord> {
    return this.repository.transaction(async (repository) => {
      const tournament = await repository.getTournament(ref.tournamentId);
      if (!tournament || tournament.groupId !== ref.groupId) notFound(missing);
      const updated: TournamentRecord = { ...edit(tournament), updatedAt: this.dependencies.now() };
      await repository.updateTournament(updated);
      return updated;
    });
  }
}
