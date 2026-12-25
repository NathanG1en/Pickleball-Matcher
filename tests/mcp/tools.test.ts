import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { DEFAULT_GROUP_ORGANIZER_PERMISSIONS } from "@/lib/domain/types";
import { setTestDependencies } from "@/lib/server/dependencies";
import { call, must, setUpConnector, START } from "./connector-harness";

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

const FOUR = ["p-host", "p-member", "p-ann", "p-ben"];
type Game = { match_id: string; match_version: number; score: unknown; status: string };

const scores = (games: Game[], team1 = 11, team2 = 7) =>
  games.map((g) => ({ match_id: g.match_id, match_version: g.match_version, team1_score: team1, team2_score: team2 }));

describe("the MCP tools (#318)", () => {
  let app: Awaited<ReturnType<typeof setUpConnector>>;
  beforeEach(async () => { app = await setUpConnector(); });
  afterEach(() => {
    setTestDependencies(null);
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  const start = (players = FOUR, courts = 1) => must("start_session", { group_id: "g1", court_count: courts, player_ids: players });
  async function startRound(sessionId: string) {
    const preview = await must("preview_round", { session_id: sessionId });
    return must("start_round", { session_id: sessionId, lineup_code: preview.lineup_code });
  }
  const openPlay = async () => {
    const session = await must("start_open_play", { group_id: "g1", name: "Drop in" });
    await must("set_attendance", { session_id: session.session_id, player_ids: ["p-member", "p-ann", "p-ben"], present: true });
    return session.session_id as string;
  };
  const game = (sessionId: string, over = {}) => ({
    session_id: sessionId, team1_player_ids: ["p-host", "p-ann"], team2_player_ids: ["p-member", "p-ben"], team1_score: 11, team2_score: 5, ...over,
  });

  it("runs a whole session with rounds", async () => {
    const session = await start();
    expect(session).toMatchObject({ type: "rounds", status: "active", court_count: 1, rounds: [] });
    expect(session.present_players).toHaveLength(4);

    const first = await startRound(session.session_id);
    const [round] = first.rounds;
    expect(round.games).toHaveLength(1);
    const scored = await must("record_scores", { session_id: session.session_id, scores: scores(round.games) });
    expect(scored.rounds[0].games[0].score).toEqual({ team1: 11, team2: 7 });

    const finished = await must("finish_round", { session_id: session.session_id, round_id: round.round_id });
    expect(finished.rounds).toHaveLength(1);
    expect(finished.rounds[0]).toMatchObject({ round_number: 1, status: "completed" });
    // A repeated request finds the round already finished instead of skipping one.
    expect((await call("finish_round", { session_id: session.session_id, round_id: round.round_id })).text).toContain("already finished");

    const second = await startRound(session.session_id);
    expect(second.rounds[0]).toMatchObject({ round_number: 2, status: "started" });
    // Scores can also be saved atomically when finishing a round.
    const third = await must("finish_round", {
      session_id: session.session_id,
      round_id: second.rounds[0].round_id,
      scores: scores(second.rounds[0].games, 11, 4),
      start_next: true,
    });
    expect(third.rounds[0]).toMatchObject({ round_number: 3, status: "started" });
    const allRounds = await must("get_session", { session_id: session.session_id, all_games: true });
    expect(allRounds.rounds[1].games[0].score).toEqual({ team1: 11, team2: 4 });

    // Atomic scoring also works when stopping before the next round.
    const finishedThird = await must("finish_round", {
      session_id: session.session_id,
      round_id: third.rounds[0].round_id,
      scores: scores(third.rounds[0].games, 11, 9),
    });
    expect(finishedThird.rounds[0]).toMatchObject({ round_number: 3, status: "completed" });
    expect(finishedThird.rounds[0].games[0].score).toEqual({ team1: 11, team2: 9 });

    const fourth = await startRound(session.session_id);
    expect(fourth.rounds[0]).toMatchObject({ round_number: 4, status: "started" });

    const summary = await must("end_session", { session_id: session.session_id });
    expect(summary).toMatchObject({ ended: false, summary: { games_finished: 3, players_present: 4 } });
    expect(summary.summary.unfinished_games_to_cancel).toHaveLength(1);
    expect((await app.repository.getSession(session.session_id))?.status).toBe("active");
    const ended = await must("end_session", { session_id: session.session_id, confirmation_code: summary.confirmation_code });
    expect(ended).toMatchObject({ ended: true, session: { status: "completed" } });
  });

  it("starts only the lineup that was previewed", async () => {
    const { session_id } = await start();
    const preview = await must("preview_round", { session_id });
    await must("set_attendance", { session_id, player_ids: ["p-cat"], present: true });
    expect((await call("start_round", { session_id, lineup_code: preview.lineup_code })).ok).toBe(false);
    await startRound(session_id);
    expect((await call("preview_round", { session_id })).text).toContain("still being played");
  });

  it("keeps a newer score when an app sends an old version", async () => {
    const { session_id } = await start();
    const { rounds: [round] } = await startRound(session_id);
    await must("record_scores", { session_id, scores: scores(round.games) });
    expect((await call("record_scores", { session_id, scores: scores(round.games, 3, 11) })).ok).toBe(false);
    expect((await must("get_session", { session_id })).rounds[0].games[0].score).toEqual({ team1: 11, team2: 7 });
    expect((await call("record_scores", { session_id, scores: scores(round.games, 9, 9) })).text).toContain("tie");
  });

  it("starts one session per group", async () => {
    await start();
    expect((await call("start_session", { group_id: "g1", court_count: 1, player_ids: FOUR })).text).toContain("already has an active session");
    await expect(app.repository.listSessions("g1")).resolves.toHaveLength(1);
  });

  it("refuses players from outside the group", async () => {
    expect((await call("start_session", { group_id: "g1", court_count: 1, player_ids: [...FOUR, "p-other"] })).ok).toBe(false);
    const { session_id } = await start();
    expect((await call("set_attendance", { session_id, player_ids: ["p-other"], present: true })).ok).toBe(false);
  });

  it("changes courts, attendance and guests", async () => {
    const { session_id } = await start();
    expect(await must("change_courts", { session_id, court_count: 2 })).toMatchObject({ court_count: 2 });
    const gone = await must("set_attendance", { session_id, player_ids: ["p-ben"], present: false });
    expect(gone.present_players.map((p: { player_id: string }) => p.player_id)).not.toContain("p-ben");
    const { added, session } = await must("add_guest", { session_id, name: "Guest Example" });
    expect(added).toEqual({ player_id: expect.any(String), name: "Guest Example" });
    expect(session.present_players).toContainEqual(added);
    expect((await call("add_guest", { session_id, name: "guest example" })).text).toContain("already on the roster");
  });

  it("runs open play, and doesn't log the same game twice", async () => {
    const session_id = await openPlay();
    const logged = await must("log_open_play_game", game(session_id));
    expect(logged).toMatchObject({ games_played: 1, games: [{ score: { team1: 11, team2: 5 } }] });
    expect((await call("log_open_play_game", game(session_id))).text).toContain("wasn't added again");
    // Swapping team1 and team2 still counts as the same game within the repeat window.
    expect((await call("log_open_play_game", game(session_id, {
      team1_player_ids: ["p-member", "p-ben"], team2_player_ids: ["p-host", "p-ann"], team1_score: 5, team2_score: 11,
    }))).text).toContain("wasn't added again");
    app.clock.now = new Date(START.getTime() + 15 * 60_000);
    // Simultaneous duplicate retries serialize inside the locked transaction so only one saves.
    const [firstParallel, secondParallel] = await Promise.all([
      call("log_open_play_game", game(session_id)),
      call("log_open_play_game", game(session_id)),
    ]);
    expect([firstParallel.ok, secondParallel.ok].sort()).toEqual([false, true]);
    expect((await must("get_session", { session_id })).games_played).toBe(2);

    const [latest] = logged.games;
    const fixed = await must("record_scores", { session_id, scores: scores([latest], 8, 11) });
    expect(fixed.games.find((g: Game) => g.match_id === latest.match_id).score).toEqual({ team1: 8, team2: 11 });
    expect((await call("record_scores", { session_id, scores: scores([latest], 11, 0) })).text).toContain("changed");

    expect((await call("preview_round", { session_id })).text).toContain("no rounds");
    const { confirmation_code } = await must("end_session", { session_id });
    expect(await must("end_session", { session_id, confirmation_code })).toMatchObject({ ended: true });
    expect((await call("log_open_play_game", game(session_id))).text).toContain("ended");
  });

  it("lets members start and run open play attendance when the group allows it", async () => {
    await app.repository.updateGroupOrganizerPermissions("g1", {
      ...DEFAULT_GROUP_ORGANIZER_PERMISSIONS,
      members_start_open_play: true,
    });
    expect((await must("list_my_groups", {}, "member")).groups).toEqual([
      { group_id: "g1", name: "Example Club", player_count: 8, can_run_sessions: false, can_start_open_play: true, active_session: null },
    ]);
    const session = await must("start_open_play", { group_id: "g1", name: "Member drop in" }, "member");
    const checkedIn = await must("set_attendance", {
      session_id: session.session_id, player_ids: ["p-ann", "p-ben"], present: true,
    }, "member");
    expect(checkedIn.present_players).toHaveLength(3);
    const { added } = await must("add_guest", { session_id: session.session_id, name: "Drop In Guest" }, "member");
    expect(added.name).toBe("Drop In Guest");
  });

  describe("ending a session", () => {
    it("needs a new code when the session changed, time passed or another app asks", async () => {
      const { session_id } = await start();
      const code = async () => (await must("end_session", { session_id })).confirmation_code as string;
      const attempt = (confirmation_code: string) => call("end_session", { session_id, confirmation_code });

      const beforeChange = await code();
      await must("set_attendance", { session_id, player_ids: ["p-cat"], present: true });
      expect((await attempt(beforeChange)).ok).toBe(false);

      const old = await code();
      app.clock.now = new Date(START.getTime() + 6 * 60_000);
      expect((await attempt(old)).ok).toBe(false);

      const { createEndSessionCode } = await import("@/lib/mcp/confirmation");
      expect((await attempt(await createEndSessionCode({ connectionId: "mcp-other", sessionId: session_id, state: "x" }, app.clock.now))).ok).toBe(false);
      expect((await attempt("made-up")).ok).toBe(false);
      expect((await app.repository.getSession(session_id))?.status).toBe("active");
    });
  });

  describe("who may do what", () => {
    it("lets members look but not run a session", async () => {
      const { session_id } = await start();
      const { rounds: [round] } = await startRound(session_id);
      expect((await must("get_session", { session_id }, "member")).session_id).toBe(session_id);
      expect((await must("list_my_groups", {}, "member")).groups).toEqual([
        {
          group_id: "g1",
          name: "Example Club",
          player_count: 8,
          can_run_sessions: false,
          can_start_open_play: false,
          active_session: { session_id, type: "rounds", name: null },
        },
      ]);
      const attempts: [string, Record<string, unknown>][] = [
        ["start_session", { group_id: "g1", court_count: 1, player_ids: FOUR }],
        ["change_courts", { session_id, court_count: 2 }],
        ["set_attendance", { session_id, player_ids: ["p-cat"], present: true }],
        ["add_guest", { session_id, name: "Guest Example" }],
        ["preview_round", { session_id }],
        ["start_round", { session_id, lineup_code: `1.${"a".repeat(22)}` }],
        ["record_scores", { session_id, scores: scores(round.games) }],
        ["finish_round", { session_id, round_id: round.round_id }],
        ["end_session", { session_id }],
      ];
      for (const [name, args] of attempts) {
        expect(await call(name, args, "member"), name).toMatchObject({ ok: false, text: expect.stringContaining("host and organizers") });
      }
    });

    it("answers an outsider as if nothing were there", async () => {
      const { session_id } = await start();
      const { rounds: [round] } = await startRound(session_id);
      const both: [string, Record<string, unknown>][] = [
        ["get_group_roster", { group_id: "g1" }],
        ["list_sessions", { group_id: "g1" }],
        ["start_session", { group_id: "g1", court_count: 1, player_ids: FOUR }],
        ["start_open_play", { group_id: "g1" }],
        ["get_session", { session_id }],
        ["change_courts", { session_id, court_count: 2 }],
        ["set_attendance", { session_id, player_ids: ["p-cat"], present: true }],
        ["add_guest", { session_id, name: "Guest Example" }],
        ["preview_round", { session_id }],
        ["record_scores", { session_id, scores: scores(round.games) }],
        ["finish_round", { session_id, round_id: round.round_id }],
        ["log_open_play_game", game(session_id)],
        ["end_session", { session_id }],
      ];
      for (const [name, args] of both) {
        const real = await call(name, args, "outsider");
        const missing = await call(name, { ...args, ...("group_id" in args ? { group_id: "nope" } : { session_id: "nope" }) }, "outsider");
        expect(real.ok, name).toBe(false);
        expect(real.text, name).toContain("not found");
        expect(real.text, name).toBe(missing.text);
      }
    });

    it("keeps games and rounds inside their own session", async () => {
      const { session_id } = await start();
      const { rounds: [round] } = await startRound(session_id);
      const otherOpenPlay = await must("start_open_play", { group_id: "g2" }, "outsider");
      expect((await call("record_scores", { session_id: otherOpenPlay.session_id, scores: scores(round.games) }, "outsider")).text).toContain("not found");
      // A cross-group match id sent to a rounds session must look identical to a nonexistent id.
      const { confirmation_code } = await must("end_session", { session_id: otherOpenPlay.session_id }, "outsider");
      await must("end_session", { session_id: otherOpenPlay.session_id, confirmation_code }, "outsider");
      await app.repository.createPlayer({ id: "p-other-2", groupId: "g2", name: "Other 2", active: true }, { initialRating: 1234 });
      const otherRounds = await must("start_session", { group_id: "g2", court_count: 1, player_ids: ["p-other", "p-other-2"] }, "outsider");
      const cross = await call("record_scores", { session_id: otherRounds.session_id, scores: scores(round.games) }, "outsider");
      const missing = await call("record_scores", {
        session_id: otherRounds.session_id,
        scores: [{ match_id: "match_missing", match_version: 1, team1_score: 11, team2_score: 7 }],
      }, "outsider");
      expect(cross.ok).toBe(false);
      expect(cross.text.toLowerCase()).toContain("not found");
      expect(cross.text).toBe(missing.text);
      expect((await must("get_session", { session_id })).rounds[0].games[0].score).toBeNull();
    });
  });

  it("sends no one else's rating, gender, email, username or account", async () => {
    const { session_id } = await start();
    await startRound(session_id);
    const answers = [
      await must("list_my_groups"), await must("get_group_roster", { group_id: "g1" }), await must("list_sessions", { group_id: "g1" }),
      await must("get_session", { session_id, all_games: true }), await must("end_session", { session_id }).then(({ summary }) => summary),
    ];
    expect(JSON.stringify(answers)).not.toMatch(/1234|rating|gender|female|@|_example|acc-/i);
  });

  it("shows players their own rating and results", async () => {
    const { session_id } = await start();
    const { rounds: [round] } = await startRound(session_id);
    await must("record_scores", { session_id, scores: scores(round.games) });
    await must("finish_round", { session_id, round_id: round.round_id, start_next: false });
    const { confirmation_code } = await must("end_session", { session_id });
    await must("end_session", { session_id, confirmation_code });
    const stats = await must("get_my_stats", {}, "member");
    expect(stats.wins + stats.losses).toBe(1);
    expect(stats.rating).toBeGreaterThan(1);
    expect(stats.sessions).toHaveLength(1);
    expect(await must("get_my_stats", { since: "2027-01-01" }, "member")).toMatchObject({ sessions_played: 0, wins: 0, sessions: [] });
  });

  it("refuses fields and values the tools don't define", async () => {
    expect((await call("list_my_groups", { account_id: "acc-member" })).ok).toBe(false);
    expect((await call("get_session", { session_id: "../g1" })).ok).toBe(false);
    expect((await call("start_session", { group_id: "g1", court_count: 0, player_ids: FOUR })).ok).toBe(false);
  });
});
