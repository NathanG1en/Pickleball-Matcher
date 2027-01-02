/** Pause auto-advance, then turn `count` pages forward from the cover. */
const pageAt = (count) => async (page) => {
  const pause = page.getByRole("button", { name: "Pause auto page turn" });
  await pause.waitFor({ state: "visible", timeout: 15_000 });
  await pause.click();
  for (let i = 0; i < count; i += 1) {
    const label = i === 0 ? "Open" : "Next";
    await page.getByRole("button", { name: label, exact: true }).click();
    await page.waitForTimeout(120);
  }
  await page.waitForTimeout(450);
};

export default [
  { name: "home-recap-invite", path: "/", as: "luna", keepRecapInvite: true },
  { name: "home-recap-unopened", path: "/", as: "hermione" },
  { name: "home-empty", path: "/", as: "dobby" },
  { name: "recap-cover", path: "/recap", as: "harrypotter", steps: pageAt(0) },
  { name: "recap-year-intro", path: "/recap?from=home", as: "harrypotter", steps: pageAt(1) },
  { name: "recap-calendar", path: "/recap?from=home", as: "harrypotter", steps: pageAt(2) },
  { name: "recap-personality", path: "/recap?from=home", as: "harrypotter", steps: pageAt(3) },
  { name: "recap-partner", path: "/recap?from=home", as: "harrypotter", steps: pageAt(6) },
  { name: "recap-nemesis", path: "/recap?from=home", as: "harrypotter", steps: pageAt(8) },
  { name: "recap-glow-up", path: "/recap?from=home", as: "harrypotter", steps: pageAt(11) },
  { name: "recap-wrap", path: "/recap?from=home", as: "harrypotter", steps: pageAt(14) },
  {
    name: "recap-share-card",
    path: "/recap?from=home",
    as: "harrypotter",
    steps: async (page) => {
      await pageAt(14)(page);
      await page.getByRole("button", { name: "Share Recap", exact: true }).click();
      await page.waitForTimeout(500);
    },
  },
  { name: "recap-empty", path: "/recap?from=home", as: "dobby", steps: pageAt(1) },
];
