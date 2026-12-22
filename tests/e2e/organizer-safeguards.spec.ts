import { test, expect, type Page } from "@playwright/test";
import { createTestGroup, addGuestPlayersToRoster } from "./test-helpers";

const lineupText = async (page: Page) => {
  await expect(page.locator(".court-card").first()).toBeVisible();
  // textContent, not innerText: innerText depends on CSS (uppercase, line breaks), which can
  // apply after a reload; the lineup itself (courts, teams, players, server) is in the DOM text.
  return (await page.locator(".court-card").allTextContents()).join(" | ").replace(/\s+/g, " ");
};

test("the proposed lineup survives reloads, and a reshuffle is remembered until the round starts", async ({ page }) => {
  test.setTimeout(90_000);
  await createTestGroup(page, `Stable Lineup ${Date.now()}-${Math.random().toString(36).slice(2, 7)}`);
  await addGuestPlayersToRoster(page, ["Alex", "Blake", "Casey", "Drew", "Ellis", "Finley", "Glenn", "Harper", "Jamie"]);

  await page.getByTestId("start-new-session-button").click();
  await page.getByTestId("select-normal-session-button").click();
  await page.getByRole("button", { name: "Select All", exact: true }).click();
  await page.click("button[data-testid='continue-to-pairings-button']");
  await page.click("button:has-text('Start Session')");
  await expect(page).toHaveURL(/\/sessions\/session_/);

  const first = await lineupText(page);
  await page.reload();
  expect(await lineupText(page)).toBe(first);
  await page.reload();
  expect(await lineupText(page)).toBe(first);

  // An explicit reshuffle changes the lineup, and a reload keeps the reshuffled one.
  await page.getByTestId("reshuffle-matchups-button").click();
  await expect.poll(() => lineupText(page)).not.toBe(first);
  const reshuffled = await lineupText(page);
  await page.reload();
  expect(await lineupText(page)).toBe(reshuffled);
});

test("tournament setup starts with no divisions and blocks divisions without eligible players", async ({ page }) => {
  test.setTimeout(45_000);
  await createTestGroup(page, `Division Guard ${Date.now()}-${Math.random().toString(36).slice(2, 7)}`);
  await addGuestPlayersToRoster(page, ["Blake", "Casey", "Drew"]); // all default to male, like the host

  await page.getByRole("tab", { name: "Activity" }).click();
  await page.getByRole("link", { name: "+ Create Tournament", exact: true }).click();
  await page.getByRole("button", { name: "Select Division Brackets →", exact: true }).click();

  await expect(page.locator("input[id^='division-check-']:checked")).toHaveCount(0);
  await expect(page.getByRole("checkbox", { name: /^Men's Singles/ })).toBeEnabled();
  for (const division of ["Women's Singles", "Women's Doubles", "Mixed Doubles"]) {
    const box = page.getByRole("checkbox", { name: new RegExp(`^${division}`) });
    await expect(box).toBeDisabled();
  }
  await expect(page.locator("label[for='division-check-womens_singles']")).toContainText("Needs 2+ eligible players");
  await expect(page.locator("label[for='division-check-womens_singles']")).toContainText("0 entrants");
});

test("attendance rows stay put, typed scores survive a reload, and the tally and summary are there", async ({ page }) => {
  test.setTimeout(120_000);
  const { groupId } = await createTestGroup(page, `Courtside Comforts ${Date.now()}-${Math.random().toString(36).slice(2, 7)}`);
  await addGuestPlayersToRoster(page, ["Alex", "Blake", "Casey", "Drew", "Ellis", "Finley", "Glenn"]);

  await page.getByTestId("start-new-session-button").click();
  await page.getByTestId("select-normal-session-button").click();
  await page.getByRole("button", { name: "Select All", exact: true }).click();
  await page.click("button[data-testid='continue-to-pairings-button']");
  await page.click("button:has-text('Start Session')");
  await expect(page).toHaveURL(/\/sessions\/session_/);
  const sessionPath = new URL(page.url()).pathname;
  await page.click("button:has-text('Start Round')");
  const confirm = page.locator("button:has-text('Confirm & Start')");
  if (await confirm.isVisible({ timeout: 2000 }).catch(() => false)) await confirm.click();
  const c1t1 = page.locator("input[aria-label='Court 1 Team 1 score']");
  await expect(c1t1).toBeVisible();
  await expect(c1t1).toHaveAttribute("inputmode", "numeric");

  // Scores typed but not saved come back after the page reloads.
  await c1t1.fill("11");
  await page.locator("input[aria-label='Court 1 Team 2 score']").fill("7");
  await page.reload();
  await expect(c1t1).toHaveValue("11");
  await expect(page.locator("input[aria-label='Court 1 Team 2 score']")).toHaveValue("7");

  // Save & Start explains what's missing.
  await expect(page.getByTestId("save-and-start-next-round-button")).toBeDisabled();
  await expect(page.getByTestId("save-start-blocked-reason")).toContainText("Court 2 needs a score");

  // Marking someone out moves their row immediately to Not here / Left, and marking present moves it back.
  await page.getByRole("button", { name: "Session Settings", exact: true }).click();
  const presentList = page.getByTestId("attendance-present-list");
  const notPresentList = page.getByTestId("attendance-not-present-list");
  await presentList.getByTestId("attendance-left-Alex").click();
  await expect(notPresentList.getByTestId("attendance-left-Alex")).toHaveAttribute("aria-pressed", "true");
  await expect(notPresentList.getByTestId("attendance-row-Alex")).toBeVisible();
  await notPresentList.getByTestId("attendance-present-Alex").click();
  await expect(presentList.getByTestId("attendance-present-Alex")).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Close", exact: true }).click();

  // The running tally is available on demand.
  await page.getByRole("button", { name: "Stats" }).click();
  await expect(page.getByRole("table").getByRole("columnheader", { name: "Played" })).toBeVisible();

  // Finish and end; the dashboard points at the summary.
  const courts = await page.locator("[data-testid^='court-match-']").count();
  for (let court = 1; court <= courts; court++) {
    await page.locator(`input[aria-label='Court ${court} Team 1 score']`).fill("11");
    const team2Input = page.locator(`input[aria-label='Court ${court} Team 2 score']`);
    await team2Input.fill(String(3 + court));
    await team2Input.blur();
    await expect(page.getByTestId(`court-match-${court}`).getByText("✓ Recorded", { exact: true })).toBeVisible();
  }
  await page.getByTestId("session-options-menu-button").click();
  await page.getByTestId("end-session-button").click();
  await page.getByTestId("confirm-end-session-button").click();
  await expect(page.getByTestId("completed-session-full-view")).toBeVisible();
  await page.goto(`/g/${groupId}`);
  await page.getByRole("tab", { name: "Activity" }).click();
  await page.getByTestId("open-recent-session-summary-button").click();
  await expect(page.getByTestId("session-summary-link")).toHaveAttribute("href", sessionPath);
});
