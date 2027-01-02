/** Open play and session summaries: a busy live session, and finished sessions of both types. */
const HOUR = 3_600_000;
const GUESTS = [
  ["Dean Thomas", "male"], ["Seamus Finnigan", "male"], ["Parvati Patil", "female"], ["Padma Patil", "female"],
  ["Fred Weasley", "male"], ["George Weasley", "male"],
];

export default async function seed({ api, sql, data }) {
  const harry = data.token;
  const usernames = Object.keys(data.tokens).filter((username) => username !== data.username);
  const accountIds = {};
  for (const username of usernames) {
    accountIds[username] = (await api("GET", "/auth/me", undefined, data.tokens[username])).account.id;
  }

  async function createGroup(name) {
    const created = await api("POST", "/groups", { name, isPublic: true }, harry);
    const groupId = created.group?.id ?? created.id;
    for (const username of usernames) {
      await api("POST", `/groups/${groupId}/players`, { accountId: accountIds[username] }, harry);
    }
    for (const [guest, gender] of GUESTS) await api("POST", `/groups/${groupId}/players`, { name: guest, gender }, harry);
    const { players } = await api("GET", `/groups/${groupId}/players`, undefined, harry);
    const ids = Object.fromEntries(players.map((player) => [player.name.split(" ")[0], player.id]));
    await api("PATCH", `/groups/${groupId}/players/${ids.Hermione}`, { organizerAction: "promote" }, harry);
    return { groupId, ids };
  }

  async function openPlay({ groupId, ids }, { name, players, games }) {
    const base = `/groups/${groupId}/open-play`;
    const { session } = await api("POST", base, name ? { name } : {}, harry);
    for (const player of players) {
      if (player !== "Harry") await api("POST", `${base}/${session.id}/players`, { playerId: ids[player] }, harry);
    }
    for (const [team1, team2, team1Score, team2Score] of games) {
      await api("POST", `${base}/${session.id}/games`, {
        team1PlayerIds: team1.map((player) => ids[player]),
        team2PlayerIds: team2.map((player) => ids[player]),
        team1Score, team2Score,
      }, harry);
    }
    return session.id;
  }

  /** Spreads a finished open play session over two hours last night, with one early departure. */
  async function spreadOverEvening(sessionId, hoursAgo, leaverId) {
    const start = new Date(Date.now() - hoursAgo * HOUR);
    const end = new Date(start.getTime() + 2.25 * HOUR);
    await sql`update sessions set started_at = ${start}, ended_at = ${end}, recorded_at = ${start} where id = ${sessionId}`;
    await sql`update session_attendance set joined_at = ${start} where session_id = ${sessionId}`;
    if (leaverId) {
      await sql`update session_attendance set left_round = joined_round, joined_at = ${new Date(start.getTime() + HOUR / 4)},
        left_at = ${new Date(end.getTime() - HOUR / 2)} where session_id = ${sessionId} and player_id = ${leaverId}`;
    }
    await sql`update matches set completed_at = ${start}::timestamptz + court_number * interval '14 minutes' where session_id = ${sessionId}`;
  }

  const games = [
    [["Harry", "Hermione"], ["Ron", "Cho"], 11, 7],
    [["Ginny", "Luna"], ["Neville", "Cho"], 11, 9],
    [["Harry", "Ginny"], ["Hermione", "Ron"], 13, 15],
    [["Luna", "Neville"], ["Cho", "Dean"], 11, 9],
    [["Harry", "Ron"], ["Ginny", "Dean"], 11, 8],
    [["Harry"], ["Ron"], 11, 5],
  ];

  // Running: enough players to overflow the chips, a repeated game, and Draco not checked in.
  const broomsticks = await createGroup("The Three Broomsticks");
  const live = await openPlay(broomsticks, {
    name: "Butterbeer social",
    players: ["Harry", "Hermione", "Ron", "Ginny", "Luna", "Neville", "Cho", "Dean", "Seamus", "Parvati", "Padma", "Fred"],
    games: [...games.slice(0, 3), games[0]],
  });

  // Finished: one played by everyone listed, one nobody played in.
  const yule = await createGroup("Yule Ball Club");
  const open = await openPlay(yule, {
    name: "Winter open play",
    players: ["Harry", "Hermione", "Ron", "Ginny", "Luna", "Neville", "Cho", "Dean", "Draco", "Fred"],
    games,
  });
  await api("POST", `/groups/${yule.groupId}/open-play/${open}/end`, {}, harry);
  await spreadOverEvening(open, 20, yule.ids.Harry);
  const empty = await openPlay(yule, { players: ["Harry", "Luna"], games: [] });
  await api("POST", `/groups/${yule.groupId}/open-play/${empty}/end`, {}, harry);
  await spreadOverEvening(empty, 44);

  // Finished with rounds: nine players on two courts, so someone always sits, and one game cancelled.
  const sessions = `/groups/${yule.groupId}/sessions`;
  const nine = ["Harry", "Hermione", "Ron", "Ginny", "Luna", "Neville", "Cho", "Draco", "Dean"];
  const { session } = await api("POST", sessions, { name: "Triwizard warm-up", courtCount: 2, playerIds: nine.map((name) => yule.ids[name]) }, harry);
  const scores = [[[11, 6], [9, 11]], [[11, 9], [4, 11]], [[12, 14], [11, 3]], [[11, 8], [11, 5]]];
  for (const roundScores of scores) {
    const { proposal } = await api("POST", `${sessions}/${session.id}/rounds/propose`, { seed: 7 }, harry);
    await api("POST", `${sessions}/${session.id}/rounds/start`, { proposal }, harry);
    const { startedRounds } = await api("GET", `${sessions}/${session.id}`, undefined, harry);
    const round = startedRounds.find((entry) => entry.round.status === "started");
    await api("POST", `${sessions}/${session.id}/rounds/complete`, {
      roundId: round.round.id,
      results: round.matches.map((match, index) => ({ matchId: match.id, team1Score: roundScores[index][0], team2Score: roundScores[index][1] })),
    }, harry);
  }
  await api("POST", `${sessions}/${session.id}/end`, {}, harry);
  const start = new Date(Date.now() - 68 * HOUR);
  await sql`update sessions set started_at = ${start}, ended_at = ${new Date(start.getTime() + 1.5 * HOUR)} where id = ${session.id}`;
  await sql`update rounds set started_at = ${start}::timestamptz + (round_number - 1) * interval '20 minutes',
    completed_at = ${start}::timestamptz + (round_number - 1) * interval '20 minutes' + interval '17 minutes' where session_id = ${session.id}`;
  await sql`update matches m set completed_at = r.completed_at from rounds r where r.id = m.round_id and r.session_id = ${session.id}`;
  const [cancelled] = await sql`select m.id from matches m join rounds r on r.id = m.round_id
    where r.session_id = ${session.id} and r.round_number = 4 and m.court_number = 2`;
  await sql`update matches set status = 'cancelled', team1_score = null, team2_score = null, completed_at = null where id = ${cancelled.id}`;
  await sql`update match_players set rating_before = null, rating_after = null where match_id = ${cancelled.id}`;

  Object.assign(data, {
    opLive: `/g/${broomsticks.groupId}/sessions/${live}`,
    opDone: `/g/${yule.groupId}/sessions/${open}`,
    opEmpty: `/g/${yule.groupId}/sessions/${empty}`,
    regularDone: `/g/${yule.groupId}/sessions/${session.id}`,
    opPlayers: broomsticks.ids,
  });
}
