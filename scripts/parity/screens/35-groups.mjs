/** Groups, polls, invite, and guest claiming parity screens (#354). */
const tap = (label) => async (page) => {
  await page.getByText(label, { exact: true }).first().click();
  await page.waitForTimeout(500);
};

export default (data) => {
  const g = data.groupsPolls;
  if (!g) return [];
  return [
    { name: "groups-list", web: "/players/groups", mobile: "/groups" },
    { name: "group-dance", path: g.dance },
    { name: "group-potions-activity", path: g.potions, steps: tap("Activity") },
    { name: "group-empty", path: g.empty },
    { name: "group-joinable", path: g.joinable },
    { name: "group-invite", path: `${g.joinable}/join` },
    { name: "group-invite-signed-out", path: `${g.joinable}/join`, as: null },
    { name: "poll-answered", path: g.answered },
    { name: "poll-signup", path: g.signup },
    { name: "poll-confirmed", path: g.confirmed },
    { name: "poll-new-prefilled", path: `${g.dance}/polls/new` },
    { name: "guest-profile", path: g.guest },
    { name: "guest-profile-signed-out", path: g.guest, as: null },
    { name: "guest-claim", path: `${g.guest}/claim` },
    { name: "guest-claim-signed-out", path: `${g.guest}/claim`, as: null },
  ];
};
