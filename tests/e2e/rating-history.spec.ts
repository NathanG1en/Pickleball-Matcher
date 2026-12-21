import { test, expect } from "@playwright/test";
import { createTestGroup, addGuestsToSession } from "./test-helpers";

test("joining a new session without playing does not reset the rating graph", async ({ page }, testInfo) => {
  test.setTimeout(45_000);
  const { groupId, hostName, hostUsername } = await createTestGroup(page, `History carry-forward ${Date.now()}`);
  await page.getByTestId("start-new-session-button").click();
  await page.getByTestId("select-open-play-button").click();
  await expect(page).toHaveURL(/\/sessions\/session_/);
  const names = ["History Ally", "History Opponent A", "History Opponent B"];
  await addGuestsToSession(page, names);
  // Host plus every guest is checked in.
  await expect(page.getByRole("heading", { name: `Checked-in Players (${names.length + 1})` })).toBeVisible();
  // On narrow screens the chip list caps at 3 rows and folds the rest into "+N more".
  const moreChips = page.getByRole("button", { name: /^\+\d+ more$/ });
  if (await moreChips.isVisible()) await moreChips.click();
  for (const name of names) {
    await expect(page.getByTestId("open-play-attendees").getByText(name, { exact: true })).toBeVisible();
  }
  const card = page.getByTestId("submit-game-card");
  await expect(card.getByTestId("select-team-1-player-1")).toContainText(hostName);
  for (const [selector, name] of [["select-team-1-player-2", "History Ally"], ["select-team-2-player-1", "History Opponent A"], ["select-team-2-player-2", "History Opponent B"]]) {
    await card.getByTestId(selector).click();
    await page.getByRole("option").filter({ hasText: name }).click();
  }
  await card.getByRole("spinbutton", { name: "Team 1 Score", exact: true }).fill("11");
  await card.getByRole("spinbutton", { name: "Team 2 Score", exact: true }).fill("7");
  await card.getByTestId("submit-game-button").click();
  await expect(page.getByTestId("open-play-matches-list")).toContainText("11");
  await expect(page.getByTestId("open-play-matches-list")).toContainText("7");
  await page.getByTestId("session-options-menu-button").click();
  await page.getByTestId("end-session-button").click();
  await page.getByTestId("confirm-end-session-button").click();
  await expect(page.getByTestId("completed-session-full-view")).toBeVisible();
  await page.goto(`/g/${groupId}`);
  await page.getByTestId("start-new-session-button").click();
  await page.getByTestId("select-normal-session-button").click();
  await page.getByRole("button", { name: "Select All", exact: true }).click();
  await page.getByTestId("continue-to-pairings-button").click();
  await page.getByRole("button", { name: "Start Session", exact: true }).click();
  await expect(page).toHaveURL(/\/sessions\/session_/);
  for (const route of ["/players", `/players/${hostUsername}`]) {
    await page.goto(route);
    // Equal provisional teams gain rating according to point-share DUPR: 1000 -> 1014.555, displayed as 3.536.
    await expect(page.locator("header").first()).toContainText("3.536");
    const lastPoint = page.getByTestId("rating-point-1");
    await expect(lastPoint).toHaveAttribute("aria-label", /^Rating 3\.536 on /);
    // Hovering shows the tooltip; moving away hides it
    const tooltip = page.getByTestId("rating-tooltip");
    await lastPoint.hover();
    await expect(tooltip).toBeVisible();
    await expect(tooltip.getByTestId("tooltip-date")).toBeVisible();
    await page.mouse.move(0, 0);
    await expect(tooltip).toBeHidden();
    // Clicking pins it; Escape dismisses it
    await lastPoint.click();
    await expect(page.getByTestId("tooltip-rating")).toContainText("3.536");
    await page.keyboard.press("Escape");
    await expect(tooltip).toBeHidden();
    await page.reload();
    await expect(lastPoint).toHaveAttribute("aria-label", /^Rating 3\.536 on /);
  }
  await page.screenshot({ path: testInfo.outputPath("rating-carried-forward.png"), fullPage: true });
});
