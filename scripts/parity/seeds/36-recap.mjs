/**
 * A 2026 season for the yearly recap. Games are recorded through the API, so ratings and chemistry
 * are real, and then moved back to autumn 2026. Dobby has no groups or games, for empty states.
 */
const REGULARS = ["harrypotter", "hermione", "ronweasley", "ginny", "luna", "neville", "chochang", "draco"];
const [H, HE, R, G, L, N, C, D] = REGULARS;

/** Each evening: its date, then games as team 1, team 2 and the score. */
const SEASON = [
  ["2026-10-03", [[H, R], [HE, G], 7, 11], [[H, R], [L, N], 11, 6], [[H, HE], [D, C], 9, 11]],
  ["2026-10-10", [[H, R], [D, G], 11, 9], [[H, L], [HE, D], 8, 11], [[HE, G], [N, C], 11, 3]],
  ["2026-10-17", [[H, R], [HE, L], 12, 10], [[H, G], [D, N], 11, 2], [[L, C], [R, HE], 6, 11]],
  ["2026-10-24", [[H, G], [HE, D], 10, 12], [[H, R], [C, D], 11, 8], [[G, L], [N, HE], 11, 7]],
  ["2026-11-01", [[H, R], [HE, D], 9, 11], [[H, N], [G, L], 7, 11], [[H, C], [R, L], 11, 5]],
  ["2026-11-08", [[H, G], [R, HE], 11, 9], [[H, G], [D, L], 11, 4], [[N, C], [R, D], 11, 8]],
  ["2026-11-15", [[H, R], [G, HE], 11, 7], [[H, L], [D, C], 11, 6], [[H, G], [N, R], 11, 0]],
  ["2026-11-22", [[H, HE], [G, D], 11, 8], [[H, R], [D, HE], 13, 11], [[L, N], [C, G], 5, 11]],
  ["2026-11-29", [[H, D], [HE, R], 6, 11], [[H, R], [G, C], 11, 9], [[H, G], [HE, D], 11, 9]],
  ["2026-12-06", [[H, R], [D, N], 11, 3], [[H, G], [L, HE], 11, 8], [[H, HE], [R, G], 11, 6]],
  ["2026-12-13", [[H, R], [HE, C], 10, 12], [[H, G], [D, R], 11, 5], [[D, HE], [N, L], 11, 6]],
  ["2026-12-20", [[H, G], [HE, R], 11, 7], [[H, R], [D, L], 11, 8], [[H, R], [HE, G], 11, 9]],
];

export default async function seed({ api, sql, data }) {
  const harry = data.tokens.harrypotter;
  const { group } = await api("POST", "/groups", { name: "Hogwarts Ladder", isPublic: true }, harry);
  for (const username of REGULARS.slice(1)) {
    const { account } = await api("GET", "/auth/me", undefined, data.tokens[username]);
    await api("POST", `/groups/${group.id}/players`, { accountId: account.id }, harry);
  }
  const { players } = await api("GET", `/groups/${group.id}/players`, undefined, harry);
  const playerId = (username) => {
    const firstName = { [H]: "Harry", [HE]: "Hermione", [R]: "Ron", [G]: "Ginny", [L]: "Luna", [N]: "Neville", [C]: "Cho", [D]: "Draco" }[username];
    return players.find((player) => player.name.startsWith(firstName)).id;
  };

  const base = `/groups/${group.id}/open-play`;
  for (const [day, ...games] of SEASON) {
    const { session } = await api("POST", base, {}, harry);
    for (const username of new Set([H, ...games.flatMap(([team1, team2]) => [...team1, ...team2])])) {
      // The host may already be checked in.
      await api("POST", `${base}/${session.id}/players`, { playerId: playerId(username) }, harry).catch((error) => {
        if (username !== H) throw error;
      });
    }
    for (const [team1, team2, team1Score, team2Score] of games) {
      await api("POST", `${base}/${session.id}/games`, {
        team1PlayerIds: team1.map(playerId), team2PlayerIds: team2.map(playerId), team1Score, team2Score,
      }, harry);
    }
    await api("POST", `${base}/${session.id}/end`, {}, harry);

    const start = new Date(`${day}T18:00:00Z`);
    const end = new Date(start.getTime() + 2 * 3_600_000);
    await sql`update sessions set started_at = ${start}, ended_at = ${end}, recorded_at = ${start} where id = ${session.id}`;
    await sql`update session_attendance set joined_at = ${start}, left_at = case when left_at is null then null else ${end}::timestamptz end where session_id = ${session.id}`;
    // Keep the order the games were played in, twenty minutes apart.
    await sql`
      update matches m set completed_at = ${start}::timestamptz + ordered.position * interval '20 minutes'
      from (select id, row_number() over (order by completed_at, id) as position from matches where session_id = ${session.id}) ordered
      where m.id = ordered.id`;
  }

  const dobby = await api("POST", "/auth/signup", {
    username: "dobby", name: "Dobby", gender: "male", password: data.password, customRating: true, initialRating: 3,
  });
  data.tokens.dobby = dobby.token;
  data.recapGroup = `/g/${group.id}`;

  // Only Luna still has the recap invitation waiting. Harry has also opened his recap.
  for (const [username, token] of Object.entries(data.tokens)) {
    if (username !== L) await api("POST", "/recap", { status: username === H ? "opened" : "seen" }, token);
  }
}
