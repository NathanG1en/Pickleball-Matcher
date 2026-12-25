import { z } from "zod";

import { conflict, invalid, notFound } from "@/lib/domain/errors";
import type { RoundProposal, SessionRecord } from "@/lib/domain/types";
import { CONFIRMATION_MINUTES, createEndSessionCode, fingerprint, isEndSessionCode } from "@/lib/mcp/confirmation";
import type { ToolContext } from "@/lib/mcp/tool-context";
import { defineTool } from "@/lib/mcp/tools/define";
import { matchId, roundId, score, sessionId, team } from "@/lib/mcp/tools/inputs";
import { changedSession, requireActive, requireRounds } from "@/lib/mcp/tools/setup-tools";
import { gameViewSchema, proposalView, proposalViewSchema, sessionView, sessionViewSchema } from "@/lib/mcp/views";

/**
 * A preview is its seed plus a fingerprint of the lineup. Starting rebuilds the lineup from the
 * seed and compares, so a round never starts with players other than the ones previewed.
 */
const lineupCode = (proposal: RoundProposal) =>
  `${proposal.seed}.${fingerprint({
    courts: proposal.courts.map((c) => [c.courtNumber, c.team1, c.team2]),
    sitting: proposal.sitting,
  })}`;

async function activeRoundSession(context: ToolContext, id: string): Promise<SessionRecord> {
  const { session } = await context.session(id, "organize");
  requireActive(session);
  requireRounds(session);
  return session;
}

async function requireNoOpenRound(context: ToolContext, session: SessionRecord): Promise<void> {
  const rounds = await context.deps.repository.listStartedRounds(session.id);
  if (rounds.some((record) => record.round.status === "started")) {
    conflict("A round is still being played. Record its scores, then use finish_round.");
  }
}

const scoreEntry = z.strictObject({
  match_id: matchId,
  match_version: z.number().int().positive().describe("The game's match_version from get_session. It stops you overwriting a newer score."),
  team1_score: score,
  team2_score: score,
});

/** An identical open play game this recent is taken as a repeated request, not a second game. */
const REPEAT_WINDOW_MS = 2 * 60_000;
const TIED_SCORE = "Games can't end in a tie.";

/** Canonical game signature regardless of which side is listed as team 1 or team 2. */
const gameKey = (team1: readonly string[], team2: readonly string[], score1: number | null, score2: number | null) =>
  JSON.stringify([
    [team1.toSorted(), score1],
    [team2.toSorted(), score2],
  ].toSorted((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b))));

export const playTools = [
  defineTool({
    name: "preview_round",
    title: "Preview the next round",
    description: "Suggests fair pickleball courts for the next round without starting it. Show the lineup to the user, then pass lineup_code to start_round. Call it again for a different lineup.",
    effect: "read",
    input: z.strictObject({ session_id: sessionId }),
    output: proposalViewSchema.extend({ round_number: z.number().int(), lineup_code: z.string() }),
    async run(input, context) {
      const session = await activeRoundSession(context, input.session_id);
      await requireNoOpenRound(context, session);
      const [proposal, roster] = await Promise.all([
        context.deps.sessions.proposeRoundForSession(session),
        context.deps.repository.listPlayers(session.groupId),
      ]);
      return { round_number: session.currentRoundNumber + 1, lineup_code: lineupCode(proposal), ...proposalView(proposal, roster) };
    },
  }),

  defineTool({
    name: "start_round",
    title: "Start a round",
    description: "Starts the pickleball round shown by preview_round. If players or courts changed since the preview, it refuses and you need a new preview.",
    effect: "write",
    input: z.strictObject({
      session_id: sessionId,
      lineup_code: z.string().max(64).regex(/^\d{1,10}\.[A-Za-z0-9_-]{22}$/, "Use the lineup_code from preview_round."),
    }),
    output: sessionViewSchema,
    async run(input, context) {
      const session = await activeRoundSession(context, input.session_id);
      await requireNoOpenRound(context, session);
      const seed = Number(input.lineup_code.split(".")[0]);
      const proposal = await context.deps.sessions.proposeRoundForSession(session, seed);
      if (lineupCode(proposal) !== input.lineup_code) {
        conflict("The players or courts changed since that preview. Preview the round again.");
      }
      await context.deps.sessions.startRound(session.id, proposal, session.version);
      return changedSession(context, session.id);
    },
  }),

  defineTool({
    name: "record_scores",
    title: "Enter or correct scores",
    description: "Saves final pickleball scores, replacing any score already there. Repeat back who won before saving if the user's wording is unclear. Correcting an ended session also updates ratings. For open play, send one game at a time.",
    effect: "destructive",
    input: z.strictObject({ session_id: sessionId, scores: z.array(scoreEntry).min(1).max(32) }),
    output: sessionViewSchema,
    async run(input, context) {
      const { session, access } = await context.session(input.session_id);
      if (input.scores.some((s) => s.team1_score === s.team2_score)) invalid(TIED_SCORE);
      const { deps } = context;
      if (session.type !== "open_play") {
        await context.requireScoring(access, session);
        await deps.sessions.recordMultipleResults(input.scores.map((s) => ({
          matchId: s.match_id, matchVersion: s.match_version, team1Score: s.team1_score, team2Score: s.team2_score,
        })), { groupId: session.groupId, sessionId: session.id });
        return changedSession(context, session.id);
      }
      const [entry, ...more] = input.scores;
      if (!entry || more.length > 0) invalid("Correct open play games one at a time.");
      const stored = (await deps.repository.listSessionGames(session.id)).find(({ game }) => game.id === entry.match_id);
      if (!stored) notFound("Game not found.");
      const side = (number: 1 | 2) => stored.matchPlayers.filter((p) => p.team === number).map((p) => p.playerId);
      await deps.openPlay.updateGame(access, {
        groupId: session.groupId, sessionId: session.id, matchId: entry.match_id, expectedVersion: entry.match_version,
        team1PlayerIds: side(1), team2PlayerIds: side(2), team1Score: entry.team1_score, team2Score: entry.team2_score,
      });
      return changedSession(context, session.id);
    },
  }),

  defineTool({
    name: "finish_round",
    title: "Finish the round",
    description: "Finishes the current pickleball round. Record scores first: every game with 3 or 4 players needs one, and unscored singles games are cancelled. By default it stops so you can preview the next round; set start_next to true only when the user asks to start the next round right away.",
    effect: "destructive",
    input: z.strictObject({ session_id: sessionId, round_id: roundId, start_next: z.boolean().default(false) }),
    output: sessionViewSchema,
    async run(input, context) {
      const session = await activeRoundSession(context, input.session_id);
      const round = await context.deps.repository.getRound(input.round_id);
      if (!round || round.sessionId !== session.id) notFound("Round not found in this session.");
      // The round id also makes a repeated request harmless: by then it is no longer the open round.
      if (round.status !== "started") conflict("That round is already finished. Read the session again.");
      if (input.start_next) {
        await context.deps.sessions.saveAndStartNextRound({
          sessionId: session.id, roundId: round.id, results: [],
          expectedSessionVersion: session.version, expectedRoundVersion: round.version,
        });
      } else {
        await context.deps.sessions.completeRound(round.id, round.version);
      }
      return changedSession(context, session.id);
    },
  }),

  defineTool({
    name: "log_open_play_game",
    title: "Log an open play game",
    description: "Saves one finished open play pickleball game in an active session. Everyone in it must be present. It updates ratings.",
    effect: "write",
    input: z.strictObject({
      session_id: sessionId,
      team1_player_ids: team,
      team2_player_ids: team,
      team1_score: score,
      team2_score: score,
    }),
    output: sessionViewSchema,
    async run(input, context) {
      const { session, access } = await context.session(input.session_id);
      if (session.type !== "open_play") invalid("This session has rounds. Use record_scores.");
      requireActive(session);
      if (input.team1_score === input.team2_score) invalid(TIED_SCORE);
      const players = [...input.team1_player_ids, ...input.team2_player_ids];
      if (new Set(players).size !== players.length) invalid("A player can only be in a game once.");
      const now = context.deps.now().getTime();
      const wanted = gameKey(input.team1_player_ids, input.team2_player_ids, input.team1_score, input.team2_score);
      const repeated = (await context.deps.repository.listSessionGames(session.id)).some(({ game, matchPlayers }) => {
        const side = (number: 1 | 2) => matchPlayers.filter((p) => p.team === number).map((p) => p.playerId);
        return game.completedAt !== null
          && Math.abs(now - game.completedAt.getTime()) < REPEAT_WINDOW_MS
          && gameKey(side(1), side(2), game.team1Score, game.team2Score) === wanted;
      });
      if (repeated) conflict("This exact game was saved a moment ago, so it wasn't added again.");
      await context.deps.openPlay.submitGame(access, {
        groupId: session.groupId, sessionId: session.id,
        team1PlayerIds: input.team1_player_ids, team2PlayerIds: input.team2_player_ids,
        team1Score: input.team1_score, team2Score: input.team2_score,
      });
      return changedSession(context, session.id);
    },
  }),

  defineTool({
    name: "end_session",
    title: "End a session",
    description: "Ends a pickleball session for everyone. It can't be reopened here. Call it without confirmation_code to get a summary and a code. Show the summary, and call it again with the code only after the user clearly says yes.",
    effect: "destructive",
    input: z.strictObject({ session_id: sessionId, confirmation_code: z.string().max(1024).optional() }),
    output: z.object({
      ended: z.boolean(),
      summary: z.object({
        session_id: z.string(),
        name: z.string().nullable(),
        players_present: z.number().int(),
        games_finished: z.number().int(),
        unfinished_games_to_cancel: z.array(gameViewSchema),
      }).optional(),
      confirmation_code: z.string().optional(),
      code_valid_minutes: z.number().int().optional(),
      next_step: z.string().optional(),
      session: sessionViewSchema.optional(),
    }),
    async run(input, context) {
      const { deps } = context;
      const { session, access } = await context.session(input.session_id, "organize");
      requireActive(session);
      const view = await sessionView(deps.repository, session, true);
      const games = "rounds" in view ? view.rounds.flatMap((round) => round.games) : view.games;
      const subject = { connectionId: deps.connectionId, sessionId: session.id, state: fingerprint([session.version, view]) };
      if (!input.confirmation_code) {
        return {
          ended: false,
          summary: {
            session_id: session.id,
            name: session.name ?? null,
            players_present: view.present_players.length,
            games_finished: games.filter((game) => game.status === "completed").length,
            unfinished_games_to_cancel: games.filter((game) => game.status === "pending"),
          },
          confirmation_code: await createEndSessionCode(subject, deps.now()),
          code_valid_minutes: CONFIRMATION_MINUTES,
          next_step: "Show this summary and ask the user to confirm before calling end_session again.",
        };
      }
      if (!(await isEndSessionCode(input.confirmation_code, subject, deps.now()))) {
        conflict("That code expired or the session changed. Call end_session without a code for a new summary.");
      }
      if (session.type === "open_play") {
        await deps.openPlay.end(access, { groupId: session.groupId, sessionId: session.id });
      } else {
        await deps.sessions.endSession(session.id);
      }
      return { ended: true, session: await changedSession(context, session.id) };
    },
  }),
];
