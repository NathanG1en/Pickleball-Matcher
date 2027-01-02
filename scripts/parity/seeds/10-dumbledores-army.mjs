import { localSecret } from "../lib.mjs";

/** Made-up players for every screenshot: a Hogwarts pickleball club. */
const WITCHES_AND_WIZARDS = [
  ["harrypotter", "Harry Potter", "male", 4.1],
  ["hermione", "Hermione Granger", "female", 4.3],
  ["ronweasley", "Ron Weasley", "male", 3.6],
  ["ginny", "Ginny Weasley", "female", 4.2],
  ["luna", "Luna Lovegood", "female", 3.7],
  ["neville", "Neville Longbottom", "male", 3.4],
  ["chochang", "Cho Chang", "female", 3.9],
  ["draco", "Draco Malfoy", "male", 3.8],
];
const GUESTS = [["Dean Thomas", "male"], ["Seamus Finnigan", "male"], ["Parvati Patil", "female"], ["Padma Patil", "female"]];

const hoursFromNow = (hours) => new Date(Date.now() + hours * 3_600_000).toISOString();

export default async function seed({ api, data }) {
  const password = localSecret("player");
  const accounts = {};
  for (const [username, name, gender, rating] of WITCHES_AND_WIZARDS) {
    const { token, account } = await api("POST", "/auth/signup", {
      username, name, gender, password, customRating: true, initialRating: rating,
    });
    accounts[username] = { id: account.id, token };
  }
  const harry = accounts.harrypotter.token;

  async function createGroup(name, { guests = GUESTS, isPublic = true } = {}) {
    const created = await api("POST", "/groups", { name, isPublic }, harry);
    const groupId = created.group?.id ?? created.id;
    for (const [username] of WITCHES_AND_WIZARDS.slice(1)) {
      await api("POST", `/groups/${groupId}/players`, { accountId: accounts[username].id }, harry);
    }
    for (const [guest, gender] of guests) await api("POST", `/groups/${groupId}/players`, { name: guest, gender }, harry);
    const { players } = await api("GET", `/groups/${groupId}/players`, undefined, harry);
    return { groupId, players: Object.fromEntries(players.map((player) => [player.name.split(" ")[0], player.id])) };
  }

  async function openPlay(group, names, games) {
    const base = `/groups/${group.groupId}/open-play`;
    const { session } = await api("POST", base, {}, harry);
    for (const name of names) {
      // The host may already be checked in.
      await api("POST", `${base}/${session.id}/players`, { playerId: group.players[name] }, harry).catch((error) => {
        if (name !== "Harry") throw error;
      });
    }
    for (const [team1, team2, score1, score2] of games) {
      await api("POST", `${base}/${session.id}/games`, {
        team1PlayerIds: team1.map((name) => group.players[name]),
        team2PlayerIds: team2.map((name) => group.players[name]),
        team1Score: score1,
        team2Score: score2,
      }, harry);
    }
    return session.id;
  }

  const eight = ["Harry", "Hermione", "Ron", "Ginny", "Luna", "Neville", "Cho", "Draco"];
  const games = [
    [["Harry", "Hermione"], ["Ron", "Draco"], 11, 7],
    [["Ginny", "Luna"], ["Neville", "Cho"], 11, 9],
    [["Harry", "Ginny"], ["Hermione", "Ron"], 9, 11],
    [["Luna", "Neville"], ["Cho", "Draco"], 11, 4],
    [["Harry", "Ron"], ["Ginny", "Draco"], 11, 8],
  ];

  // The main group: a finished session and an open poll, with nothing in progress.
  const army = await createGroup("Dumbledore's Army");
  const finished = await openPlay(army, eight, games);
  await api("POST", `/groups/${army.groupId}/open-play/${finished}/end`, {}, harry);
  const created = await api("POST", `/groups/${army.groupId}/polls`, {
    pollType: "vote", title: "Friday night dinks", playAt: hoursFromNow(72), votingDeadline: hoursFromNow(48),
    options: [{ courtName: "Room of Requirement" }, { courtName: "Quidditch Pitch" }], publishImmediately: true,
  }, harry);

  // A group with a round being played, and one with open play running.
  const quidditch = await createGroup("Quidditch Cup");
  const sessions = `/groups/${quidditch.groupId}/sessions`;
  const { session } = await api("POST", sessions, { courtCount: 2, playerIds: [...eight, "Dean"].map((name) => quidditch.players[name]) }, harry);
  const { proposal } = await api("POST", `${sessions}/${session.id}/rounds/propose`, {}, harry);
  await api("POST", `${sessions}/${session.id}/rounds/start`, { proposal }, harry);
  const hogsmeade = await createGroup("Hogsmeade Open Play");
  const running = await openPlay(hogsmeade, eight, games.slice(0, 2));

  Object.assign(data, {
    username: "harrypotter",
    password,
    token: harry,
    tokens: Object.fromEntries(Object.entries(accounts).map(([username, account]) => [username, account.token])),
    groupId: army.groupId,
    players: army.players,
    group: `/g/${army.groupId}`,
    finished: `/g/${army.groupId}/sessions/${finished}`,
    poll: `/g/${army.groupId}/polls/${created.poll?.id ?? created.id}`,
    live: `/g/${quidditch.groupId}/sessions/${session.id}`,
    openPlay: `/g/${hogsmeade.groupId}/sessions/${running}`,
  });
}
