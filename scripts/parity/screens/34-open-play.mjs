/** Open play and finished sessions, for the host, an organizer, a member and someone not checked in. */
const settle = (page, ms = 500) => page.waitForTimeout(ms);
const openMenu = async (page) => {
  await page.getByRole("button", { name: /^(Session|Open Play) options$/i }).first().click();
  await settle(page);
};
const menuItem = (label) => async (page) => {
  await openMenu(page);
  await page.getByText(label, { exact: true }).last().click();
  await settle(page, 700);
};
/** Picks a player from one of the Submit Game menus. */
const pick = async (page, slot, name) => {
  await page.getByRole("combobox", { name: slot, exact: true }).click();
  await settle(page, 300);
  await page.getByRole("option", { name: new RegExp(`^${name}`) }).click();
  await settle(page, 300);
};
const fillGame = async (page) => {
  await pick(page, "Team 1 Player 2", "Hermione Granger");
  await pick(page, "Team 2 Player 1", "Ron Weasley");
  await pick(page, "Team 2 Player 2", "Cho Chang");
  await page.getByLabel("Select Team 1 as Winner").click();
  await page.getByLabel("Team 2 Score").fill("7");
  await settle(page);
};
const TALL = 2100;

export default (data) => [
  { name: "open-play-host", path: data.opLive, height: TALL, scrolled: true },
  { name: "open-play-organizer", path: data.opLive, as: "hermione", height: TALL },
  { name: "open-play-member", path: data.opLive, as: "ronweasley", height: TALL, scrolled: true },
  { name: "open-play-not-checked-in", path: data.opLive, as: "draco", height: 1700 },
  { name: "open-play-menu", path: data.opLive, steps: openMenu },
  { name: "open-play-chips-open", path: data.opLive, steps: async (page) => {
    await page.getByText(/^\+\d+ more$/).first().click();
    await settle(page);
  } },
  { name: "open-play-player-menu", path: data.opLive, height: 1300, steps: async (page) => {
    await page.getByRole("combobox", { name: "Team 1 Player 2" }).click();
    await settle(page);
  } },
  { name: "open-play-filled", path: data.opLive, height: 1300, steps: fillGame },
  { name: "open-play-rotated", path: data.opLive, height: 1300, steps: async (page) => {
    await fillGame(page);
    await page.getByRole("button", { name: "Rotate" }).click();
    await settle(page);
  } },
  { name: "open-play-duplicate", path: data.opLive, steps: async (page) => {
    await fillGame(page);
    await page.getByRole("button", { name: "Record Game Result" }).click();
    await settle(page);
  } },
  { name: "open-play-error", path: data.opLive, steps: async (page) => {
    await page.getByRole("button", { name: "Record Game Result" }).click();
    await settle(page);
    await page.getByText(/^Please select all players/).scrollIntoViewIfNeeded();
  } },
  { name: "open-play-singles", path: data.opLive, height: 1300, steps: async (page) => {
    await page.getByText("1v1", { exact: true }).click();
    await settle(page);
  } },
  { name: "open-play-edit-game", path: data.opLive, height: TALL, steps: async (page) => {
    await page.getByRole("button", { name: "Edit", exact: true }).first().click();
    await settle(page);
  } },
  { name: "open-play-delete-game", path: data.opLive, steps: async (page) => {
    await page.getByText("Delete", { exact: true }).first().click();
    await settle(page);
  } },
  { name: "open-play-add-player", path: data.opLive, steps: async (page) => {
    await page.getByRole("button", { name: "Add player or guest" }).click();
    await settle(page, 1500);
  } },
  { name: "open-play-add-guest", path: data.opLive, steps: async (page) => {
    await page.getByRole("button", { name: "Add player or guest" }).click();
    await settle(page);
    await page.getByText("Add Guest", { exact: true }).first().click();
    await settle(page);
  } },
  { name: "open-play-rename", path: data.opLive, steps: menuItem("Rename Session") },
  { name: "open-play-date", path: data.opLive, steps: menuItem("Change Date") },
  { name: "open-play-end", path: data.opLive, steps: menuItem("End Session") },
  { name: "open-play-name-edit", path: data.opLive, steps: async (page) => {
    await page.getByRole("button", { name: "Edit session name" }).click();
    await settle(page);
  } },
  { name: "summary-open-play", path: data.opDone, height: 3000, scrolled: true },
  { name: "summary-open-play-member", path: data.opDone, as: "luna", height: 2900 },
  { name: "summary-open-play-menu", path: data.opDone, steps: openMenu },
  { name: "summary-open-play-empty", path: data.opEmpty, height: 1300 },
  { name: "summary-revise", path: data.opDone, steps: async (page) => {
    await page.getByRole("button", { name: "Revise Session" }).click();
    await settle(page, 700);
  } },
  { name: "summary-revise-players", path: data.opDone, steps: async (page) => {
    await page.getByRole("button", { name: "Revise Session" }).click();
    await settle(page, 700);
    await page.getByText(/^Players \(\d+\)$/).click();
    await settle(page);
  } },
  { name: "summary-highlights-wins", path: data.opDone, steps: async (page) => {
    await page.getByLabel("Show highlight 2 of 3").click();
    await settle(page, 900);
  } },
  { name: "summary-highlights-partners", path: data.opDone, steps: async (page) => {
    await page.getByLabel("Show highlight 3 of 3").click();
    await settle(page, 900);
  } },
  { name: "summary-regular", path: data.regularDone, height: 2900, scrolled: true },
  { name: "summary-regular-member", path: data.regularDone, as: "luna", height: 2900 },
  { name: "summary-regular-mine", path: data.regularDone, height: 2900, steps: async (page) => {
    await page.getByText("My Games", { exact: true }).click();
    await settle(page);
  } },
  { name: "summary-regular-edit", path: data.regularDone, height: 2900, steps: async (page) => {
    await page.getByRole("button", { name: "Edit Result" }).first().click();
    await settle(page);
  } },
  { name: "summary-regular-menu", path: data.regularDone, steps: openMenu },
  { name: "summary-delete", path: data.regularDone, steps: menuItem("Delete Session") },
  { name: "summary-duplicate", path: data.regularDone, steps: menuItem("Duplicate Session") },
];
