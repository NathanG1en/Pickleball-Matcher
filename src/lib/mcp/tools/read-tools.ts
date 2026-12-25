import { z } from "zod";

import { actorOf, can, GroupAccess } from "@/lib/auth/group-access";
import { eloToDupr } from "@/lib/domain/rating-display";
import { notFound } from "@/lib/domain/errors";
import { defineTool } from "@/lib/mcp/tools/define";
import { groupId, sessionId } from "@/lib/mcp/tools/inputs";
import {
  playerView,
  playerViewSchema,
  sessionSummary,
  sessionSummarySchema,
  sessionView,
  sessionViewSchema,
} from "@/lib/mcp/views";

const rating = (elo: number) => Number(eloToDupr(elo).toFixed(3));

export const readTools = [
  defineTool({
    name: "list_my_groups",
    title: "List my groups",
    description: "Lists the pickleball groups the player belongs to, whether they can run sessions or start open play there, and any active session.",
    effect: "read",
    input: z.strictObject({}),
    output: z.object({
      groups: z.array(z.object({
        group_id: z.string(),
        name: z.string(),
        player_count: z.number().int(),
        can_run_sessions: z.boolean(),
        can_start_open_play: z.boolean(),
        active_session: z.object({
          session_id: z.string(),
          type: z.enum(["open_play", "rounds"]),
          name: z.string().nullable(),
        }).nullable(),
      })),
    }),
    async run(_input, context) {
      const { deps } = context;
      const groups = await deps.repository.listAccountGroups(deps.accountId);
      const actor = actorOf(deps.accountId);
      return {
        groups: await Promise.all(groups.map(async (group) => {
          const canRunSessions = Boolean(group.isHost || group.isOrganizer);
          const [canStartOpenPlay, sessions] = await Promise.all([
            canRunSessions
              ? Promise.resolve(true)
              : can(new GroupAccess(deps.repository, group.id, actor), "start_open_play").then((d) => d.allowed),
            deps.repository.listSessions(group.id),
          ]);
          const rawActive = sessions.find((s) => s.status === "active");
          const active = rawActive ? await context.asShown(rawActive) : null;
          return {
            group_id: group.id,
            name: group.name,
            player_count: group.playerCount,
            can_run_sessions: canRunSessions,
            can_start_open_play: canStartOpenPlay,
            active_session: active?.status === "active"
              ? {
                  session_id: active.id,
                  type: active.type === "open_play" ? "open_play" as const : "rounds" as const,
                  name: active.name ?? null,
                }
              : null,
          };
        })),
      };
    },
  }),

  defineTool({
    name: "get_group_roster",
    title: "Get a group's roster",
    description: "Lists a pickleball group's active players with the ids other tools need. Use it to match names to ids. If two players could match a name, ask which one.",
    effect: "read",
    input: z.strictObject({ group_id: groupId }),
    output: z.object({ my_player_id: z.string().nullable(), players: z.array(playerViewSchema) }),
    async run(input, context) {
      const access = await context.group(input.group_id);
      const [roster, me] = await Promise.all([
        context.deps.repository.listPlayers(input.group_id, { includeInactive: false }),
        access.accountPlayer(),
      ]);
      return { my_player_id: me?.id ?? null, players: roster.map(playerView) };
    },
  }),

  defineTool({
    name: "list_sessions",
    title: "List a group's sessions",
    description: "Lists a pickleball group's sessions, newest first. An active session is one being played now.",
    effect: "read",
    input: z.strictObject({
      group_id: groupId,
      limit: z.number().int().min(1).max(50).default(10),
    }),
    output: z.object({ sessions: z.array(sessionSummarySchema) }),
    async run(input, context) {
      await context.group(input.group_id);
      const sessions = (await context.deps.repository.listSessions(input.group_id))
        .toSorted((a, b) => b.startedAt.getTime() - a.startedAt.getTime())
        .slice(0, input.limit);
      return { sessions: (await Promise.all(sessions.map((s) => context.asShown(s)))).map(sessionSummary) };
    },
  }),

  defineTool({
    name: "get_session",
    title: "Get a session",
    description: "Shows who is present in a pickleball session and the current round's courts and scores, or an open play session's latest games. Read it before changing a session. Set all_games to true only when earlier rounds or games are needed.",
    effect: "read",
    input: z.strictObject({ session_id: sessionId, all_games: z.boolean().default(false) }),
    output: sessionViewSchema,
    async run(input, context) {
      const { session } = await context.session(input.session_id);
      return sessionView(context.deps.repository, session, input.all_games);
    },
  }),

  defineTool({
    name: "get_my_stats",
    title: "Get my stats",
    description: "Shows the player's own pickleball rating, wins, losses and session results. It never covers anyone else.",
    effect: "read",
    input: z.strictObject({
      since: z.iso.date().optional().describe("Only count sessions on or after this UTC date, as YYYY-MM-DD."),
      session_limit: z.number().int().min(0).max(50).default(10).describe("How many sessions to list."),
    }),
    output: z.object({
      rating: z.number(),
      rated_games_played: z.number().int(),
      since: z.string().nullable(),
      sessions_played: z.number().int(),
      wins: z.number().int(),
      losses: z.number().int(),
      sessions: z.array(z.object({
        session_id: z.string(),
        group: z.string(),
        started_at: z.string(),
        wins: z.number().int(),
        losses: z.number().int(),
        rating_after: z.number(),
      })),
    }),
    async run(input, { deps }) {
      const [account, history] = await Promise.all([
        deps.repository.getPlayerAccount(deps.accountId),
        deps.repository.listPlayerSessionHistory(deps.accountId),
      ]);
      if (!account) notFound("Player not found.");
      const from = input.since ? Date.parse(`${input.since}T00:00:00Z`) : 0;
      const counted = history
        .filter((item) => item.startedAt.getTime() >= from)
        .toSorted((a, b) => b.startedAt.getTime() - a.startedAt.getTime());
      return {
        rating: rating(account.rating ?? account.initialRating),
        rated_games_played: account.ratedGamesPlayed ?? 0,
        since: input.since ?? null,
        sessions_played: counted.length,
        wins: counted.reduce((total, item) => total + item.wins, 0),
        losses: counted.reduce((total, item) => total + item.losses, 0),
        sessions: counted.slice(0, input.session_limit).map((item) => ({
          session_id: item.sessionId,
          group: item.groupName,
          started_at: item.startedAt.toISOString(),
          wins: item.wins,
          losses: item.losses,
          rating_after: rating(item.rating),
        })),
      };
    },
  }),
];
