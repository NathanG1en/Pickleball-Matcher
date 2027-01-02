/** Taps a control by its visible label, in either app. */
const tap = (label) => async (page) => {
  await page.getByText(label, { exact: true }).first().click();
  await page.waitForTimeout(500);
};

export default (data) => [
  { name: "group-roster", path: data.group, scrolled: true },
  { name: "group-activity", path: data.group, steps: tap("Activity") },
  { name: "group-polls", path: data.group, steps: async (page) => {
    await page.getByText(/^Polls/).first().click();
    await page.waitForTimeout(500);
  } },
  { name: "group-leaderboard", path: data.group, steps: tap("Leaderboard") },
  { name: "session-new", path: `${data.group}/sessions/new`, scrolled: true },
  { name: "session-live", path: data.live, scrolled: true },
  { name: "open-play", path: data.openPlay, scrolled: true },
  { name: "session-summary", path: data.finished, scrolled: true },
  { name: "poll", path: data.poll, scrolled: true },
  { name: "poll-new", path: `${data.group}/polls/new`, scrolled: true },
];
