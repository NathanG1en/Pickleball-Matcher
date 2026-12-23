"use server";

import { guardAction, runAction } from "@/app/actions/action-result";
import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";

import {
  getActionRepository,
  requireOrganizer,
} from "@/app/actions/action-context";
import type { ActionResult } from "@/app/actions/action-result";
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
import {
  addTeamTournamentLineSchema,
  createTeamTournamentSchema,
  createTournamentSchema,
  editParticipantSlotSchema,
  reshuffleDivisionSchema,
  swapTournamentSlotsSchema,
  updateTeamTournamentLineSchema,
  updateTournamentMatchSchema,
  updateTournamentNameSchema,
  updateTournamentStatusSchema,
} from "@/lib/validation/tournament";

export async function createTournamentAction(
  input: unknown,
): Promise<ActionResult<TournamentRecord>> {
  return runAction(input, {
    schema: createTournamentSchema,
    invalid: { firstIssue: "Invalid tournament parameters", fieldErrors: true },
    fallback: "Failed to create tournament",
  }, async (values) => {
    const { groupId, name, divisions, playerIds, playerGenders } = values;
    await requireOrganizer(groupId);
    const repo = getActionRepository();

    // Apply gender overrides to copies used for the brackets; they are saved to the
    // roster together with the tournament below (#225), so a refused create changes nothing.
    const genderUpdates: { id: string; gender: (typeof playerGenders & object)[string] }[] = [];
    const allPlayers = (await repo.listPlayers(groupId, { includeInactive: false })).map((p) => {
      const gender = playerGenders?.[p.id];
      if (gender === undefined || p.gender === gender) return p;
      genderUpdates.push({ id: p.id, gender });
      return { ...p, gender };
    });

    const selectedPlayers = allPlayers.filter((p) => playerIds.includes(p.id));

    if (selectedPlayers.length < 2) {
      return {
        ok: false,
        error: "At least 2 players are required to create a tournament.",
      };
    }

    const brackets: Record<string, TournamentBracket> = {};
    for (const div of divisions) {
      const participants = createParticipantsForDivision(div, selectedPlayers);
      if (participants.length < MIN_DIVISION_ENTRANTS) {
        return {
          ok: false,
          error: `${TOURNAMENT_DIVISION_LABELS[div]} needs at least ${MIN_DIVISION_ENTRANTS} eligible entrants. Set player genders on the roster or remove that division.`,
        };
      }
      brackets[div] = generateBracket(div, participants, { randomize: true });
    }

    const now = new Date();
    const tournament: TournamentRecord = {
      id: `tr_${randomUUID().slice(0, 12)}`,
      groupId,
      name,
      status: "active",
      divisions,
      brackets,
      createdAt: now,
      updatedAt: now,
    };

    await repo.transaction(async (transaction) => {
      for (const update of genderUpdates) {
        await transaction.updatePlayer({ id: update.id, groupId, gender: update.gender });
      }
      await transaction.createTournament(tournament);
    });
    revalidatePath(`/g/${groupId}`);
    return { ok: true, data: tournament };
  });
}

export async function updateTournamentMatchAction(
  input: unknown,
): Promise<ActionResult<TournamentRecord>> {
  return runAction(input, {
    schema: updateTournamentMatchSchema,
    invalid: { firstIssue: "Invalid match update parameters", fieldErrors: true },
    fallback: "Failed to update match",
  }, async (values) => {
    const { tournamentId, groupId, division, matchId, winnerId, score1, score2 } = values;
    await requireOrganizer(groupId);
    const repo = getActionRepository();

    const tournament = await repo.getTournament(tournamentId);
    if (!tournament || tournament.groupId !== groupId) {
      return { ok: false, error: "Tournament not found" };
    }

    const bracket = tournament.brackets[division];
    if (!bracket) {
      return { ok: false, error: "Division bracket not found" };
    }

    const updatedBracket = setMatchWinner(
      bracket,
      matchId,
      winnerId ?? null,
      score1 !== undefined || score2 !== undefined ? { score1: score1 ?? null, score2: score2 ?? null } : undefined,
    );

    const updatedTournament: TournamentRecord = {
      ...tournament,
      brackets: {
        ...tournament.brackets,
        [division]: updatedBracket,
      },
      updatedAt: new Date(),
    };

    await repo.updateTournament(updatedTournament);
    revalidatePath(`/g/${groupId}/tournaments/${tournamentId}`);
    return { ok: true, data: updatedTournament };
  });
}

export async function swapTournamentSlotsAction(
  input: unknown,
): Promise<ActionResult<TournamentRecord>> {
  return runAction(input, {
    schema: swapTournamentSlotsSchema,
    invalid: { firstIssue: "Invalid slot swap parameters", fieldErrors: true },
    fallback: "Failed to swap slots",
  }, async (values) => {
    const { tournamentId, groupId, division, match1Id, slot1, match2Id, slot2 } = values;
    await requireOrganizer(groupId);
    const repo = getActionRepository();

    const tournament = await repo.getTournament(tournamentId);
    if (!tournament || tournament.groupId !== groupId) {
      return { ok: false, error: "Tournament not found" };
    }

    const bracket = tournament.brackets[division];
    if (!bracket) {
      return { ok: false, error: "Division bracket not found" };
    }

    const updatedBracket = swapParticipants(bracket, match1Id, slot1, match2Id, slot2);

    const updatedTournament: TournamentRecord = {
      ...tournament,
      brackets: {
        ...tournament.brackets,
        [division]: updatedBracket,
      },
      updatedAt: new Date(),
    };

    await repo.updateTournament(updatedTournament);
    revalidatePath(`/g/${groupId}/tournaments/${tournamentId}`);
    return { ok: true, data: updatedTournament };
  });
}

export async function editTournamentSlotAction(
  input: unknown,
): Promise<ActionResult<TournamentRecord>> {
  return runAction(input, {
    schema: editParticipantSlotSchema,
    invalid: { firstIssue: "Invalid slot edit parameters", fieldErrors: true },
    fallback: "Failed to edit slot",
  }, async (values) => {
    const { tournamentId, groupId, division, matchId, slot, newParticipantId } = values;
    await requireOrganizer(groupId);
    const repo = getActionRepository();

    const tournament = await repo.getTournament(tournamentId);
    if (!tournament || tournament.groupId !== groupId) {
      return { ok: false, error: "Tournament not found" };
    }

    const bracket = tournament.brackets[division];
    if (!bracket) {
      return { ok: false, error: "Division bracket not found" };
    }

    const updatedBracket = updateMatchParticipant(bracket, matchId, slot, newParticipantId);

    const updatedTournament: TournamentRecord = {
      ...tournament,
      brackets: {
        ...tournament.brackets,
        [division]: updatedBracket,
      },
      updatedAt: new Date(),
    };

    await repo.updateTournament(updatedTournament);
    revalidatePath(`/g/${groupId}/tournaments/${tournamentId}`);
    return { ok: true, data: updatedTournament };
  });
}

export async function reshuffleTournamentDivisionAction(
  input: unknown,
): Promise<ActionResult<TournamentRecord>> {
  return runAction(input, {
    schema: reshuffleDivisionSchema,
    invalid: { firstIssue: "Invalid reshuffle parameters", fieldErrors: true },
    fallback: "Failed to reshuffle matchups",
  }, async (values) => {
    const { tournamentId, groupId, division } = values;
    await requireOrganizer(groupId);
    const repo = getActionRepository();

    const tournament = await repo.getTournament(tournamentId);
    if (!tournament || tournament.groupId !== groupId) {
      return { ok: false, error: "Tournament not found" };
    }

    const bracket = tournament.brackets[division];
    if (!bracket) {
      return { ok: false, error: "Division bracket not found" };
    }

    const updatedBracket = reshuffleBracketMatchups(bracket);

    const updatedTournament: TournamentRecord = {
      ...tournament,
      brackets: {
        ...tournament.brackets,
        [division]: updatedBracket,
      },
      updatedAt: new Date(),
    };

    await repo.updateTournament(updatedTournament);
    revalidatePath(`/g/${groupId}/tournaments/${tournamentId}`);
    return { ok: true, data: updatedTournament };
  });
}

export async function updateTournamentNameAction(
  input: unknown,
): Promise<ActionResult<TournamentRecord>> {
  return runAction(input, {
    schema: updateTournamentNameSchema,
    invalid: { firstIssue: "Invalid tournament name", fieldErrors: true },
    fallback: "Failed to update tournament name",
  }, async (values) => {
    const { tournamentId, groupId, name } = values;
    await requireOrganizer(groupId);
    const repo = getActionRepository();

    const tournament = await repo.getTournament(tournamentId);
    if (!tournament || tournament.groupId !== groupId) {
      return { ok: false, error: "Tournament not found" };
    }

    const updatedTournament: TournamentRecord = {
      ...tournament,
      name,
      updatedAt: new Date(),
    };

    await repo.updateTournament(updatedTournament);
    revalidatePath(`/g/${groupId}/tournaments/${tournamentId}`);
    return { ok: true, data: updatedTournament };
  });
}

export async function updateTournamentStatusAction(
  input: unknown,
): Promise<ActionResult<TournamentRecord>> {
  return runAction(input, {
    schema: updateTournamentStatusSchema,
    invalid: { firstIssue: "Invalid tournament status", fieldErrors: true },
    fallback: "Failed to update tournament status",
  }, async (values) => {
    const { tournamentId, groupId, status } = values;
    await requireOrganizer(groupId);
    const repo = getActionRepository();

    const tournament = await repo.getTournament(tournamentId);
    if (!tournament || tournament.groupId !== groupId) {
      return { ok: false, error: "Tournament not found" };
    }

    const updatedTournament: TournamentRecord = {
      ...tournament,
      status,
      updatedAt: new Date(),
    };

    await repo.updateTournament(updatedTournament);
    revalidatePath(`/g/${groupId}`);
    revalidatePath(`/g/${groupId}/tournaments/${tournamentId}`);
    return { ok: true, data: updatedTournament };
  });
}

export async function deleteTournamentAction(
  input: { tournamentId: string; groupId: string },
): Promise<ActionResult> {
  return guardAction({ fallback: "Failed to delete tournament" }, async () => {
    await requireOrganizer(input.groupId);
    const repo = getActionRepository();
    await repo.deleteTournament(input.tournamentId, input.groupId);
    revalidatePath(`/g/${input.groupId}`);
    return { ok: true, data: undefined };
  });
}

export async function createTeamTournamentAction(
  input: unknown,
): Promise<ActionResult<TournamentRecord>> {
  return runAction(input, {
    schema: createTeamTournamentSchema,
    invalid: { firstIssue: "Invalid team tournament parameters", fieldErrors: true },
    fallback: "Failed to create team tournament",
  }, async (values) => {
    const { groupId, name, teams: inputTeams, scoringType } = values;
    await requireOrganizer(groupId);
    const repo = getActionRepository();

    const pairs: TeamTournamentPair[] = [];
    const teams: TeamTournamentTeam[] = [];

    for (let i = 0; i < inputTeams.length; i++) {
      const t = inputTeams[i]!;
      const teamPairIds: string[] = [];

      for (const [p1, p2] of t.pairPlayerIds) {
        const pairId = `pair_${randomUUID().slice(0, 8)}`;
        pairs.push({
          id: pairId,
          player1Id: p1,
          player2Id: p2,
        });
        teamPairIds.push(pairId);
      }

      teams.push({
        id: `team_${i + 1}`,
        name: t.name,
        color: t.color,
        pairIds: teamPairIds,
        soloPlayerIds: t.soloPlayerIds,
      });
    }

    const lines = generateDefaultLines(teams, pairs);

    const now = new Date();
    const tournament: TournamentRecord = {
      id: `tr_${randomUUID().slice(0, 12)}`,
      groupId,
      name,
      status: "active",
      format: "team_dual",
      divisions: [],
      brackets: {},
      teamData: {
        pairs,
        teams,
        lines,
        format: "dual_meet",
        scoringType,
      },
      createdAt: now,
      updatedAt: now,
    };

    await repo.createTournament(tournament);
    revalidatePath(`/g/${groupId}`);
    return { ok: true, data: tournament };
  });
}

export async function updateTeamTournamentLineAction(
  input: unknown,
): Promise<ActionResult<TournamentRecord>> {
  return runAction(input, {
    schema: updateTeamTournamentLineSchema,
    invalid: { firstIssue: "Invalid line update parameters", fieldErrors: true },
    fallback: "Failed to update match line",
  }, async (values) => {
    const {
      tournamentId,
      groupId,
      lineId,
      team1Score,
      team2Score,
      team1PlayerIds,
      team2PlayerIds,
    } = values;
    await requireOrganizer(groupId);
    const repo = getActionRepository();

    const tournament = await repo.getTournament(tournamentId);
    if (!tournament || tournament.groupId !== groupId || !tournament.teamData) {
      return { ok: false, error: "Team tournament not found" };
    }

    const lines = tournament.teamData.lines.map((line) => {
      if (line.id !== lineId) return line;

      const isCompleted = team1Score !== null && team2Score !== null;
      const isInProgress = !isCompleted && (team1Score !== null || team2Score !== null);
      const status: "completed" | "in_progress" | "pending" = isCompleted
        ? "completed"
        : isInProgress
        ? "in_progress"
        : "pending";

      return {
        ...line,
        team1Score,
        team2Score,
        team1PlayerIds: team1PlayerIds ?? line.team1PlayerIds,
        team2PlayerIds: team2PlayerIds ?? line.team2PlayerIds,
        status,
      };
    });

    const updatedTournament: TournamentRecord = {
      ...tournament,
      teamData: {
        ...tournament.teamData,
        lines,
      },
      updatedAt: new Date(),
    };

    await repo.updateTournament(updatedTournament);
    revalidatePath(`/g/${groupId}`);
    revalidatePath(`/g/${groupId}/tournaments/${tournamentId}`);
    return { ok: true, data: updatedTournament };
  });
}

export async function addTeamTournamentLineAction(
  input: unknown,
): Promise<ActionResult<TournamentRecord>> {
  return runAction(input, {
    schema: addTeamTournamentLineSchema,
    invalid: { firstIssue: "Invalid line parameters", fieldErrors: true },
    fallback: "Failed to add match line",
  }, async (values) => {
    const { tournamentId, groupId, name, type, team1PlayerIds, team2PlayerIds } = values;
    await requireOrganizer(groupId);
    const repo = getActionRepository();

    const tournament = await repo.getTournament(tournamentId);
    if (!tournament || tournament.groupId !== groupId || !tournament.teamData) {
      return { ok: false, error: "Team tournament not found" };
    }

    const newLine: TeamTournamentLine = {
      id: `line_${randomUUID().slice(0, 8)}`,
      lineNumber: tournament.teamData.lines.length + 1,
      name,
      type,
      team1PlayerIds,
      team2PlayerIds,
      team1Score: null,
      team2Score: null,
      status: "pending",
    };

    const updatedTournament: TournamentRecord = {
      ...tournament,
      teamData: {
        ...tournament.teamData,
        lines: [...tournament.teamData.lines, newLine],
      },
      updatedAt: new Date(),
    };

    await repo.updateTournament(updatedTournament);
    revalidatePath(`/g/${groupId}`);
    revalidatePath(`/g/${groupId}/tournaments/${tournamentId}`);
    return { ok: true, data: updatedTournament };
  });
}

