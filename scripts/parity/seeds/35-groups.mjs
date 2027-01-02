/** Groups, polls and guests in the states the group, poll and guest pages can show. */
const HOUR = 3_600_000;
const DAY = 24 * HOUR;

/** A fixed clock time some days ahead, so screenshots read like a real evening session. */
function evening(daysAhead, hour = 18, minute = 30) {
  const at = new Date(Date.now() + daysAhead * DAY);
  at.setHours(hour, minute, 0, 0);
  return at.toISOString();
}

/** The same Sunday-start week number the web app uses. */
function trainingWeek(date = new Date()) {
  const sunday = new Date(date.getFullYear(), date.getMonth(), date.getDate() - date.getDay());
  const start = new Date(sunday.getFullYear(), 0, 1);
  const days = Math.round((Date.UTC(sunday.getFullYear(), sunday.getMonth(), sunday.getDate()) - Date.UTC(sunday.getFullYear(), 0, 1)) / DAY);
  return { year: sunday.getFullYear(), week: Math.floor((days + start.getDay()) / 7) + 1 };
}

export default async function seed({ api, sql, data }) {
  const tokens = data.tokens;
  const ids = Object.fromEntries(
    (await sql`select username, id from player_accounts`).map((account) => [account.username, account.id]),
  );

  async function createGroup(host, name, members, { isPublic = true, guests = [] } = {}) {
    const { group } = await api("POST", "/groups", { name, isPublic }, tokens[host]);
    for (const username of members) {
      await api("POST", `/groups/${group.id}/players`, { accountId: ids[username] }, tokens[host]);
    }
    for (const [guest, gender] of guests) {
      await api("POST", `/groups/${group.id}/players`, { name: guest, gender }, tokens[host]);
    }
    return group.id;
  }

  async function createPoll(host, groupId, input) {
    const { poll } = await api("POST", `/groups/${groupId}/polls`, { publishImmediately: true, ...input }, tokens[host]);
    return poll;
  }

  const vote = (username, groupId, poll, courts, cantMakeIt = false) =>
    api("POST", `/groups/${groupId}/polls/${poll.id}/vote`, {
      selectedOptionIds: poll.options.filter((option) => courts.includes(option.courtName)).map((option) => option.id),
      cantMakeIt,
    }, tokens[username]);

  async function weeklyPlan(groupId, host) {
    const { year, week } = trainingWeek();
    const planId = `plan_${groupId}`;
    await sql`insert into group_training_plans (id, group_id, year, week_number, title, focus_notes, status, published_at, created_by_account_id)
      values (${planId}, ${groupId}, ${year}, ${week}, 'Soft hands week', 'Keep the paddle out in front.', 'published', now(), ${ids[host]})`;
    for (const [index, drill] of ["ch_crosscourt_dink_streak", "ch_volley_rally_challenge", "ch_roll_and_reset"].entries()) {
      await sql`insert into group_training_plan_items (id, plan_id, challenge_id, sort_order) values (${`${planId}_${index}`}, ${planId}, ${drill}, ${index})`;
    }
  }

  // A poll people have answered, except the signed-in player.
  const dance = await createGroup("harrypotter", "Yule Ball Dinkers", ["hermione", "ronweasley", "ginny", "luna", "neville"]);
  const answered = await createPoll("harrypotter", dance, {
    pollType: "vote", title: "Saturday doubles", playAt: evening(3), votingDeadline: evening(1, 12, 0),
    options: [
      { courtName: "Great Hall Courts", address: "1 Castle Road, Hogsmeade" },
      { courtName: "Black Lake Park", address: "9 Shoreline Path, Hogsmeade" },
      { courtName: "Astronomy Tower Gym" },
    ],
  });
  await vote("hermione", dance, answered, ["Great Hall Courts", "Black Lake Park"]);
  await vote("ronweasley", dance, answered, ["Great Hall Courts"]);
  await vote("ginny", dance, answered, ["Great Hall Courts", "Black Lake Park"]);
  await vote("luna", dance, answered, ["Great Hall Courts"]);
  await vote("neville", dance, answered, [], true);

  // A group the player belongs to without organizing, with an open signup, a confirmed poll and a plan.
  const potions = await createGroup("hermione", "Potions Club", ["harrypotter", "ronweasley", "luna", "neville"], { guests: [["Colin Creevey", "male"]] });
  const [lunaPlayer] = await sql`select id from players where group_id = ${potions} and account_id = ${ids.luna}`;
  await api("PATCH", `/groups/${potions}/players/${lunaPlayer.id}`, { organizerAction: "promote" }, tokens.hermione);
  const signup = await createPoll("hermione", potions, {
    pollType: "open_signup", title: "Drop-in dinking", playAt: evening(2),
    options: [
      { courtName: "Dungeon Courts", address: "3 Cellar Lane, Hogsmeade", playAt: evening(2) },
      { courtName: "Greenhouse Three", playAt: evening(3, 10, 0) },
    ],
  });
  await vote("ronweasley", potions, signup, ["Dungeon Courts"]);
  await vote("luna", potions, signup, ["Dungeon Courts", "Greenhouse Three"]);
  const confirmed = await createPoll("hermione", potions, {
    pollType: "vote", title: "Exam week game", playAt: evening(4), votingDeadline: evening(2, 12, 0),
    options: [{ courtName: "Dungeon Courts", address: "3 Cellar Lane, Hogsmeade" }, { courtName: "Owlery Roof" }],
  });
  await vote("harrypotter", potions, confirmed, ["Dungeon Courts"]);
  await vote("luna", potions, confirmed, ["Dungeon Courts"]);
  await api("POST", `/groups/${potions}/polls/${confirmed.id}/confirm`, { confirmedOptionId: confirmed.options[0].id, notify: false }, tokens.hermione);
  await weeklyPlan(potions, "hermione");

  // A new group with nobody else in it, a group the player can join, and one they help organize.
  const empty = await createGroup("harrypotter", "Owlery Crew", [], { isPublic: false });
  const joinable = await createGroup("draco", "Slytherin Slammers", ["chochang", "ginny"]);
  const organizing = await createGroup("chochang", "Ravenclaw Rally", ["harrypotter", "luna", "neville"]);
  const [harryPlayer] = await sql`select id from players where group_id = ${organizing} and account_id = ${ids.harrypotter}`;
  await api("PATCH", `/groups/${organizing}/players/${harryPlayer.id}`, { organizerAction: "promote" }, tokens.chochang);
  await weeklyPlan(organizing, "chochang");

  // Older sessions for the past sessions list and calendar.
  for (const [index, days] of [3, 8, 12, 20, 33].entries()) {
    const startedAt = new Date(Date.now() - days * DAY);
    await sql`insert into sessions (id, group_id, name, type, status, court_count, started_at, ended_at)
      values (${`session_past_${index}`}, ${data.groupId}, ${index === 1 ? "Patronus Practice" : null}, 'open_play', 'completed', 2, ${startedAt}, ${new Date(startedAt.getTime() + 2 * HOUR)})`;
  }

  const [guest] = await sql`select guest_accounts.share_token from players join guest_accounts on guest_accounts.id = players.guest_account_id
    where players.group_id = ${data.groupId} and players.name = 'Dean Thomas'`;
  data.groupsPolls = {
    dance: `/g/${dance}`,
    answered: `/g/${dance}/polls/${answered.id}`,
    potions: `/g/${potions}`,
    signup: `/g/${potions}/polls/${signup.id}`,
    confirmed: `/g/${potions}/polls/${confirmed.id}`,
    empty: `/g/${empty}`,
    joinable: `/g/${joinable}`,
    organizing: `/g/${organizing}`,
    guest: `/guests/${guest.share_token}`,
  };
}
