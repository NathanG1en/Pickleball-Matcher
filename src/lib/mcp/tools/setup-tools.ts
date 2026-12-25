import { z } from "zod";

import { can } from "@/lib/auth/group-access";
import { conflict, invalid, notAllowed } from "@/lib/domain/errors";
import { normalizeInitialRating } from "@/lib/domain/rating-display";
import type { SessionRecord } from "@/lib/domain/types";
import type { ToolContext } from "@/lib/mcp/tool-context";
import { defineTool } from "@/lib/mcp/tools/define";
import { courtCount, groupId, playerId, playersPerCourt, sessionId } from "@/lib/mcp/tools/inputs";
import { playerView, playerViewSchema, sessionView, sessionViewSchema } from "@/lib/mcp/views";

type CourtSizes = (2 | 3 | 4)[] | undefined;

/** The session after a change, so the app always holds current ids and versions. */
export async function changedSession(context: ToolContext, id: string) {
  const { session } = await context.session(id);
  context.deps.changed(session.groupId, session);
  return sessionView(context.deps.repository, session);
}

export function requireActive(session: SessionRecord): void {
  if (session.status !== "active") invalid("This session has ended.");
}

export const requireRounds = (session: SessionRecord): void => {
  if (session.type === "open_play") invalid("Open play has no rounds or court setup. Log its games with log_open_play_game.");
};

export const setupTools = [
  defineTool({
    name: "start_session",
    title: "Start a session with rounds",
    description: "Starts a pickleball session where the app makes fair, balanced rounds. Confirm the players and court count with the user first. It doesn't start a round: use preview_round next. For drop-in play without rounds, use start_open_play.",
    effect: "write",
    input: z.strictObject({
      group_id: groupId,
      court_count: courtCount,
      players_per_court: playersPerCourt.optional(),
      player_ids: z.array(playerId).min(2).max(128).describe("Everyone who is present."),
    }),
    output: sessionViewSchema,
    async run(input, context) {
      await context.group(input.group_id, "organize");
      const { deps } = context;
      if (new Set(input.player_ids).size !== input.player_ids.length) invalid("List each player once.");
      const active = new Set((await deps.repository.listPlayers(input.group_id, { includeInactive: false })).map((p) => p.id));
      if (input.player_ids.some((id) => !active.has(id))) invalid("Every player must be active on this group's roster.");
      const session = await deps.repository.transaction(async (repository) => {
        // The same lock session starts take, so a repeated request can't start a second session.
        await repository.lockGroupSessionStart(input.group_id);
        const sessions = await Promise.all((await repository.listSessions(input.group_id)).map((s) => context.asShown(s, repository)));
        if (sessions.some((s) => s.status === "active")) {
          conflict("This group already has an active session. Use list_sessions to find it.");
        }
        return deps.sessionsOn(repository).startSession({
          groupId: input.group_id,
          courtCount: input.court_count,
          courtPlayerCounts: input.players_per_court as CourtSizes,
          playerIds: input.player_ids,
        });
      });
      return changedSession(context, session.id);
    },
  }),

  defineTool({
    name: "start_open_play",
    title: "Start open play",
    description: "Starts a drop-in pickleball session with no rounds, where games are logged as they finish. The player is checked in automatically. Add others with set_attendance.",
    effect: "write",
    input: z.strictObject({ group_id: groupId, name: z.string().trim().min(1).max(80).optional() }),
    output: sessionViewSchema,
    async run(input, context) {
      const access = await context.group(input.group_id);
      const session = await context.deps.openPlay.start(access, { groupId: input.group_id, name: input.name });
      return changedSession(context, session.id);
    },
  }),

  defineTool({
    name: "change_courts",
    title: "Change courts",
    description: "Changes how many courts a pickleball session uses, from the next round on. The round being played doesn't change.",
    effect: "write",
    input: z.strictObject({
      session_id: sessionId,
      court_count: courtCount,
      players_per_court: playersPerCourt.optional(),
    }),
    output: sessionViewSchema,
    async run(input, context) {
      const { session } = await context.session(input.session_id, "organize");
      requireActive(session);
      requireRounds(session);
      await context.deps.sessions.updateCourtConfig({
        sessionId: session.id,
        courtCount: input.court_count,
        courtPlayerCounts: input.players_per_court as CourtSizes,
      });
      return changedSession(context, session.id);
    },
  }),

  defineTool({
    name: "set_attendance",
    title: "Mark players here or gone",
    description: "Marks one or more roster players as present in or gone from an active pickleball session. With rounds, it takes effect from the next round.",
    effect: "write",
    input: z.strictObject({
      session_id: sessionId,
      player_ids: z.array(playerId).min(1).max(128).describe("One or more player ids from get_group_roster."),
      present: z.boolean(),
    }),
    output: sessionViewSchema,
    async run(input, context) {
      const { session, access } = await context.session(input.session_id);
      if (session.type !== "open_play" && !(await can(access, "organize")).allowed) {
        notAllowed("Only this group's host and organizers can do that.");
      }
      requireActive(session);
      if (new Set(input.player_ids).size !== input.player_ids.length) invalid("List each player once.");
      const active = new Set((await context.deps.repository.listPlayers(session.groupId, { includeInactive: false })).map((p) => p.id));
      if (input.player_ids.some((id) => !active.has(id))) invalid("Every player must be active on this group's roster.");
      for (const id of input.player_ids) {
        const target = { groupId: session.groupId, sessionId: session.id, playerId: id };
        if (session.type !== "open_play") {
          await context.deps.sessions.changeAttendance({ ...target, present: input.present });
        } else if (input.present) {
          await context.deps.openPlay.addPlayer(access, target);
        } else {
          await context.deps.openPlay.removePlayer(access, target);
        }
      }
      return changedSession(context, session.id);
    },
  }),

  defineTool({
    name: "add_guest",
    title: "Add a new guest",
    description: "Adds someone new to the pickleball group's roster and marks them present in an active session. Check get_group_roster first: if they're already on it, use set_attendance.",
    effect: "write",
    input: z.strictObject({
      session_id: sessionId,
      name: z.string().trim().min(1).max(60),
      starting_rating: z.number().min(2).max(8).default(3.5).describe("Their level from 2.0 to 8.0. Use 3.5 if unknown."),
    }),
    output: z.object({ added: playerViewSchema, session: sessionViewSchema }),
    async run(input, context) {
      const { session, access } = await context.session(input.session_id);
      if (session.type !== "open_play" && !(await can(access, "organize")).allowed) {
        notAllowed("Only this group's host and organizers can do that.");
      }
      requireActive(session);
      const { deps } = context;
      const roster = await deps.repository.listPlayers(session.groupId, { includeInactive: false });
      if (roster.some((player) => player.name.trim().toLowerCase() === input.name.toLowerCase())) {
        conflict("Someone with that name is already on the roster. Use set_attendance, or give the guest a different name.");
      }
      const initialRating = normalizeInitialRating(input.starting_rating);
      const guest = session.type === "open_play"
        ? (await deps.openPlay.addGuest(access, {
            groupId: session.groupId,
            sessionId: session.id,
            guest: { id: deps.nextRecordId("p"), groupId: session.groupId, name: input.name, gender: null, active: true },
            initialRating,
          })).guest
        : await deps.sessionAdmin.addGuest(session, { name: input.name, gender: null, initialRating });
      return { added: playerView(guest), session: await changedSession(context, session.id) };
    },
  }),
];
