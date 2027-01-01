import { test, expect } from "@playwright/test";
import { createTestGroup, addGuestsToSession, expectCheckedInPlayers } from "./test-helpers";

test("joining a new session without playing does not reset the rating graph", async ({ page }, testInfo) => {
  test.setTimeout(45_000);
  const { groupId, hostName, hostUsername } = await createTestGroup(page, `History carry-forward ${Date.now()}-${Math.random().toString(36).slice(2, 7)}`);
  await page.getByTestId("start-new-session-button").click();
  await page.getByTestId("select-open-play-button").click();
  await expect(page).toHaveURL(/\/sessions\/session_/);
  const names = ["History Ally", "History Opponent A", "History Opponent B"];
  await addGuestsToSession(page, names);
  await expectCheckedInPlayers(page, names);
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
    await page.getByTestId("profile-tab-insights").click();
    const firstPoint = page.getByTestId("rating-point-0");
    const lastPoint = page.getByTestId("rating-point-1");
    await expect(lastPoint).toHaveAttribute("aria-label", /^Rating 3\.536 on /);
    // Hovering shows the tooltip; moving away hides it
    const tooltip = page.getByTestId("rating-tooltip");
    await lastPoint.hover();
    await expect(tooltip).toBeVisible();
    await expect(tooltip.getByTestId("tooltip-date")).toBeVisible();
    await page.mouse.move(0, 0);
    await expect(tooltip).toBeHidden();
    // Clicking individual dots pins each point; Escape dismisses it
    await firstPoint.click();
    await expect(page.getByTestId("tooltip-rating")).toContainText("3.536");
    await lastPoint.click();
    await expect(page.getByTestId("tooltip-rating")).toContainText("3.536");
    await page.keyboard.press("Escape");
    await expect(tooltip).toBeHidden();
    // Click-and-drag across the chart smoothly scrubs between points and pins the release point
    const scrubberBox = await page.getByTestId("rating-chart-scrubber").boundingBox();
    expect(scrubberBox).not.toBeNull();
    if (scrubberBox) {
      const y = scrubberBox.y + scrubberBox.height / 2;
      const startX = scrubberBox.x + scrubberBox.width * 0.85;
      const endX = scrubberBox.x + scrubberBox.width * 0.15;
      await page.mouse.move(startX, y);
      await page.mouse.down();
      await expect(tooltip).toBeVisible();
      await page.mouse.move(endX, y, { steps: 10 });
      await expect(firstPoint).toHaveAttribute("aria-pressed", "true");
      await page.mouse.up();
      await page.mouse.move(0, 0);
      await expect(tooltip).toBeVisible();
      await expect(firstPoint).toHaveAttribute("aria-pressed", "true");
      await page.keyboard.press("Escape");
      await expect(tooltip).toBeHidden();
    }
    await page.reload();
    await expect(lastPoint).toHaveAttribute("aria-label", /^Rating 3\.536 on /);
  }
  await page.screenshot({ path: testInfo.outputPath("rating-carried-forward.png"), fullPage: true });
});
