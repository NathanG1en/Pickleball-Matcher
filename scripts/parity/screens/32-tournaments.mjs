/** Taps the first visible control with this text or label, in either app. */
async function tap(page, name) {
  const byRole = page.getByRole("button", { name, exact: true }).first();
  await ((await byRole.count()) ? byRole : page.getByText(name, { exact: true }).first()).click();
  await page.waitForTimeout(500);
}
const steps = (...names) => async (page) => {
  for (const name of names) await tap(page, name);
};
const TALL = 1900;

export default (data) => {
  const create = `${data.group}/tournaments/new`;
  const bracket = [/^Select Division Brackets/];
  const team = [/^Select Team Tournament/];
  return [
    { name: "tournament-new", path: create },
    { name: "tournament-new-bracket", path: create, steps: steps(...bracket), scrolled: true },
    { name: "tournament-new-bracket-full", path: create, steps: steps(...bracket, "Select All"), height: 2300 },
    { name: "tournament-new-team", path: create, steps: steps(...team), scrolled: true },
    { name: "tournament-new-team-full", path: create, steps: steps(...team, "Auto-Pair Remaining Free Agents", /Auto-Balance Teams/), height: 2700 },
    { name: "tournament-bracket", path: data.triwizard, scrolled: true },
    { name: "tournament-bracket-full", path: data.triwizard, height: TALL },
    { name: "tournament-bracket-champion", path: data.triwizard, steps: steps("Women's Singles") },
    { name: "tournament-bracket-member", path: data.triwizard, as: "hermione", height: TALL },
    { name: "tournament-menu", path: data.triwizard, steps: steps("Tournament options") },
    { name: "tournament-delete", path: data.triwizard, steps: steps("Tournament options", "Delete Tournament") },
    { name: "tournament-rename", path: data.triwizard, steps: steps("Edit tournament name") },
    { name: "tournament-reshuffle", path: data.triwizard, steps: steps("Reshuffle Matchups") },
    { name: "tournament-edit-match", path: data.triwizard, steps: steps("Edit") },
    { name: "tournament-score-error", path: data.triwizard, steps: async (page) => {
      await page.getByRole("button", { name: "Save", exact: true }).nth(1).click();
      await page.waitForTimeout(400);
      await page.evaluate(() => window.scrollTo(0, 0));
    } },
    { name: "tournament-team", path: data.houseCup, scrolled: true },
    { name: "tournament-team-full", path: data.houseCup, height: 1400 },
    { name: "tournament-team-member", path: data.houseCup, as: "hermione", height: 1200 },
    { name: "tournament-team-score", path: data.houseCup, steps: steps(/^Edit Score/) },
    { name: "tournament-team-add-line", path: data.houseCup, steps: steps("+ Add Deciding Line") },
  ];
};
