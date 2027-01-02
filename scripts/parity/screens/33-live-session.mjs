const clickText = async (page, label) => {
  await page.getByText(label, { exact: true }).first().click();
  await page.waitForTimeout(450);
};

const openSettingsTab = (tabLabel) => async (page) => {
  await page.getByRole("button", { name: "Session Settings" }).first().click();
  await page.waitForTimeout(450);
  if (tabLabel !== "Attendance") {
    await page.getByRole("tab", { name: tabLabel }).first().click();
    await page.waitForTimeout(400);
  }
};

export default (data) => [
  {
    name: "live-new-format",
    path: `${data.group}/sessions/new`,
  },
  {
    name: "live-new-attendance",
    path: `${data.group}/sessions/new`,
    steps: async (page) => {
      await clickText(page, "Start Matchmaking →");
      await clickText(page, "Select All");
    },
  },
  {
    name: "live-new-pairings",
    path: `${data.group}/sessions/new`,
    steps: async (page) => {
      await clickText(page, "Start Matchmaking →");
      await clickText(page, "Select All");
      await clickText(page, "Continue to Pairings →");
    },
  },
  {
    name: "live-round-active",
    path: data.liveRoundTwo,
    scrolled: true,
  },
  {
    name: "live-round-upnext",
    path: data.liveRoundTwo,
    steps: async (page) => {
      await page.getByText(/^Up Next \(R3\)/).first().click();
      await page.waitForTimeout(400);
    },
  },
  {
    name: "live-lineup-proposal",
    path: data.liveProposal,
  },
  {
    name: "live-settings-attendance",
    path: data.liveRoundTwo,
    steps: openSettingsTab("Attendance"),
  },
  {
    name: "live-settings-courts",
    path: data.liveRoundTwo,
    steps: openSettingsTab("Courts"),
  },
  {
    name: "live-settings-partners",
    path: data.liveRoundTwo,
    steps: openSettingsTab("Partners"),
  },
  {
    name: "live-settings-prefs",
    path: data.liveRoundTwo,
    steps: openSettingsTab("Prefs"),
  },
  {
    name: "live-pickup-dialog",
    path: data.liveRoundTwo,
    steps: async (page) => {
      await clickText(page, "+ Add Game");
    },
  },
  {
    name: "live-player-view",
    path: data.liveRoundTwo,
    as: data.livePlayer,
  },
  // Absent when the one sitting out is the host or a guest.
  ...(data.liveSitter ? [{ name: "live-player-sitting", path: data.liveRoundTwo, as: data.liveSitter }] : []),
  {
    name: "live-waiting-player",
    path: data.liveProposal,
    as: "hermione",
  },
];
