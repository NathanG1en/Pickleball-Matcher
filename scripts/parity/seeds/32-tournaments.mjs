/** Two tournaments in Dumbledore's Army: a bracket being played and a finished team one. */
export default async function seed({ api, data }) {
  const base = `/groups/${data.groupId}/tournaments`;
  const call = (method, route, body) => api(method, `${base}${route}`, body, data.token);

  const divisions = ["mens_singles", "womens_singles", "mixed_doubles"];
  const { tournament: triwizard } = await call("POST", "", {
    name: "Triwizard Tournament", divisions, playerIds: Object.values(data.players),
  });
  let current = triwizard;
  const play = async (division, matchId, score1, score2) => {
    const match = current.brackets[division].matches.find((m) => m.id === matchId);
    const winnerId = score1 > score2 ? match.participant1Id : match.participant2Id;
    current = (await call("PATCH", `/${current.id}/matches/${matchId}`, { division, winnerId, score1, score2 })).tournament;
  };
  // Men's singles is part way through, women's is decided, and mixed has not started.
  await play("mens_singles", "mens_singles_r1_m3", 11, 7);
  await play("mens_singles", "mens_singles_r2_m1", 9, 11);
  for (const match of triwizard.brackets.womens_singles.matches.filter((m) => m.status !== "bye")) {
    await play("womens_singles", match.id, 11, 4 + match.matchNumber);
  }

  const ids = (...names) => names.map((name) => data.players[name]);
  const { tournament: houseCup } = await call("POST", "", {
    format: "team_dual",
    name: "House Cup",
    teams: [
      { name: "Gryffindor", color: "#ef4444", pairPlayerIds: [ids("Harry", "Hermione"), ids("Ron", "Ginny")], soloPlayerIds: ids("Neville") },
      { name: "Slytherin", color: "#3b82f6", pairPlayerIds: [ids("Draco", "Cho"), ids("Luna", "Padma")], soloPlayerIds: ids("Seamus") },
    ],
  });
  const results = [[11, 6], [8, 11], [11, 9]];
  for (const [index, line] of houseCup.teamData.lines.entries()) {
    const [team1Score, team2Score] = results[index];
    await call("PATCH", `/${houseCup.id}/lines/${line.id}`, { team1Score, team2Score });
  }
  await call("PATCH", `/${houseCup.id}`, { status: "completed" });

  data.triwizard = `/g/${data.groupId}/tournaments/${triwizard.id}`;
  data.houseCup = `/g/${data.groupId}/tournaments/${houseCup.id}`;
}
