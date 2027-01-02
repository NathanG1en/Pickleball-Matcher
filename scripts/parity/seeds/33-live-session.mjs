/**
 * Extra Dumbledore's Army sessions for Start Session and Live Session parity screenshots:
 * - A session waiting on its Round 1 lineup (proposal for organizer, waiting card for players)
 * - A session in Round 2 with Round 1 completed, one court recorded, a Stay Together pair,
 *   and a pending partner request so every tab and state has realistic made-up data.
 */
export default async function seedLiveSession({ api, data }) {
  const harry = data.tokens.harrypotter;
  const ron = data.tokens.ronweasley;
  const members = ["hermione", "ronweasley", "ginny", "luna", "neville", "chochang", "draco"];
  const guests = [
    ["Fred Weasley", "male"],
    ["George Weasley", "male"],
  ];

  // Look up existing account ids from Dumbledore's Army roster.
  const { players: armyPlayers } = await api("GET", `/groups/${data.groupId}/players`, undefined, harry);
  const accountByUsername = Object.fromEntries(
    armyPlayers.filter((p) => p.username && p.accountId).map((p) => [p.username, p.accountId]),
  );

  async function createClub(name) {
    const created = await api("POST", "/groups", { name, isPublic: true }, harry);
    const groupId = created.group?.id ?? created.id;
    for (const username of members) {
      if (accountByUsername[username]) {
        await api("POST", `/groups/${groupId}/players`, { accountId: accountByUsername[username] }, harry);
      }
    }
    for (const [guestName, gender] of guests) {
      await api("POST", `/groups/${groupId}/players`, { name: guestName, gender }, harry);
    }
    const { players } = await api("GET", `/groups/${groupId}/players`, undefined, harry);
    const byFirst = Object.fromEntries(players.map((p) => [p.name.split(" ")[0], p.id]));
    return { groupId, byFirst };
  }

  // 1. Order of the Phoenix: session started, Round 1 not started yet (proposal / waiting view).
  const order = await createClub("Order of the Phoenix");
  const orderNine = ["Harry", "Hermione", "Ron", "Ginny", "Luna", "Neville", "Cho", "Draco", "Fred"];
  const { session: proposalSession } = await api(
    "POST",
    `/groups/${order.groupId}/sessions`,
    {
      name: "Thursday Matchmaking",
      courtCount: 2,
      playerIds: orderNine.map((name) => order.byFirst[name]),
    },
    harry,
  );

  // 2. Triwizard Cup: Round 1 completed, Round 2 in progress with 1 court scored, Stay Together pair,
  //    and a pending partner request from Ron -> Hermione.
  const triwizard = await createClub("Triwizard Cup");
  const triNine = ["Harry", "Hermione", "Ron", "Ginny", "Luna", "Neville", "Cho", "Draco", "Fred"];
  const triBase = `/groups/${triwizard.groupId}/sessions`;
  const { session: activeSession } = await api(
    "POST",
    triBase,
    {
      name: "Triwizard Night",
      courtCount: 2,
      playerIds: triNine.map((name) => triwizard.byFirst[name]),
      stayTogetherPairs: [[triwizard.byFirst.Harry, triwizard.byFirst.Ginny]],
    },
    harry,
  );

  const { proposal: r1Proposal } = await api("POST", `${triBase}/${activeSession.id}/rounds/propose`, {}, harry);
  await api(
    "POST",
    `${triBase}/${activeSession.id}/rounds/start`,
    { proposal: r1Proposal },
    harry,
  );
  const snap1 = await api("GET", `${triBase}/${activeSession.id}`, undefined, harry);
  const r1Started = snap1.startedRounds.at(-1);

  const r1Results = r1Started.matches.map((match, idx) => ({
    matchId: match.id,
    team1Score: idx === 0 ? 11 : 8,
    team2Score: idx === 0 ? 6 : 11,
  }));
  await api(
    "POST",
    `${triBase}/${activeSession.id}/rounds/complete`,
    { roundId: r1Started.round.id, results: r1Results },
    harry,
  );

  const { proposal: r2Proposal } = await api("POST", `${triBase}/${activeSession.id}/rounds/propose`, {}, harry);
  await api(
    "POST",
    `${triBase}/${activeSession.id}/rounds/start`,
    { proposal: r2Proposal },
    harry,
  );
  const snap2 = await api("GET", `${triBase}/${activeSession.id}`, undefined, harry);
  const r2Started = snap2.startedRounds.at(-1);

  // Record Court 1 of Round 2 so we compare both a recorded court and an in-play court.
  const firstMatch = r2Started.matches[0];
  if (firstMatch) {
    await api(
      "PATCH",
      `${triBase}/${activeSession.id}/matches/${firstMatch.id}`,
      { team1Score: 11, team2Score: 7 },
      harry,
    );
  }

  // Add a pending partner request from Ron to Hermione for the Partners settings tab.
  if (ron && triwizard.byFirst.Hermione) {
    await api(
      "POST",
      `${triBase}/${activeSession.id}/partner-requests`,
      { partnerPlayerId: triwizard.byFirst.Hermione },
      ron,
    ).catch(() => {});
  }

  // The lineup differs each time: who plays the unfinished game, and who sits out.
  const usernames = new Map(snap2.players.map((player) => [player.id, player.username]));
  const others = (ids) => ids.map((id) => usernames.get(id)).filter((name) => name && name !== "harrypotter");
  const playing = r2Started.matchPlayers.filter((entry) => entry.matchId !== firstMatch.id).map((entry) => entry.playerId);
  const onCourt = new Set(r2Started.matchPlayers.map((entry) => entry.playerId));
  const present = snap2.attendance.filter((entry) => entry.leftRound === null).map((entry) => entry.playerId);

  Object.assign(data, {
    livePlayer: others(playing)[0],
    liveSitter: others(present.filter((id) => !onCourt.has(id)))[0],
    liveProposal: `/g/${order.groupId}/sessions/${proposalSession.id}`,
    liveRoundTwo: `/g/${triwizard.groupId}/sessions/${activeSession.id}`,
  });
}
