"use server";

import { revalidatePath } from "next/cache";

import { guardAction, runAction } from "@/app/actions/action-result";
import { getTournamentService, requireOrganizer } from "@/app/actions/action-context";
import type { ActionResult } from "@/app/actions/action-result";
import type { TournamentRecord } from "@/lib/domain/types";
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

/**
 * Tournament actions parse input, check the organizer, call TournamentService (#299) and
 * refresh the pages that show the tournament. The rules live in the service.
 */

function revalidateTournament(groupId: string, tournamentId: string, { dashboard = false } = {}) {
  if (dashboard) revalidatePath(`/g/${groupId}`);
  revalidatePath(`/g/${groupId}/tournaments/${tournamentId}`);
}

export async function createTournamentAction(
  input: unknown,
): Promise<ActionResult<TournamentRecord>> {
  return runAction(input, {
    schema: createTournamentSchema,
    invalid: { firstIssue: "Invalid tournament parameters", fieldErrors: true },
    fallback: "Failed to create tournament",
  }, async (values) => {
    await requireOrganizer(values.groupId);
    const tournament = await getTournamentService().create(values);
    revalidatePath(`/g/${values.groupId}`);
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
    await requireOrganizer(values.groupId);
    const tournament = await getTournamentService().recordMatch(values);
    revalidateTournament(values.groupId, values.tournamentId);
    return { ok: true, data: tournament };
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
    await requireOrganizer(values.groupId);
    const tournament = await getTournamentService().swapSlots(values);
    revalidateTournament(values.groupId, values.tournamentId);
    return { ok: true, data: tournament };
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
    await requireOrganizer(values.groupId);
    const tournament = await getTournamentService().editSlot(values);
    revalidateTournament(values.groupId, values.tournamentId);
    return { ok: true, data: tournament };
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
    await requireOrganizer(values.groupId);
    const tournament = await getTournamentService().reshuffleDivision(values, values.division);
    revalidateTournament(values.groupId, values.tournamentId);
    return { ok: true, data: tournament };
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
    await requireOrganizer(values.groupId);
    const tournament = await getTournamentService().rename(values, values.name);
    revalidateTournament(values.groupId, values.tournamentId);
    return { ok: true, data: tournament };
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
    await requireOrganizer(values.groupId);
    const tournament = await getTournamentService().setStatus(values, values.status);
    revalidateTournament(values.groupId, values.tournamentId, { dashboard: true });
    return { ok: true, data: tournament };
  });
}

export async function deleteTournamentAction(
  input: { tournamentId: string; groupId: string },
): Promise<ActionResult> {
  return guardAction({ fallback: "Failed to delete tournament" }, async () => {
    await requireOrganizer(input.groupId);
    await getTournamentService().delete(input);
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
    await requireOrganizer(values.groupId);
    const tournament = await getTournamentService().createTeamTournament(values);
    revalidatePath(`/g/${values.groupId}`);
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
    await requireOrganizer(values.groupId);
    const tournament = await getTournamentService().updateTeamLine(values);
    revalidateTournament(values.groupId, values.tournamentId, { dashboard: true });
    return { ok: true, data: tournament };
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
    await requireOrganizer(values.groupId);
    const tournament = await getTournamentService().addTeamLine(values);
    revalidateTournament(values.groupId, values.tournamentId, { dashboard: true });
    return { ok: true, data: tournament };
  });
}
