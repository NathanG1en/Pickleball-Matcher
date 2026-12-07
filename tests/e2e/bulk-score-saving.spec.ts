import { expect, test } from "@playwright/test";
import { createTestGroup, addGuestPlayersToRoster } from "./test-helpers";

test("Save All persists every court and rejects a stale tab without replacing newer scores", async ({ page }) => {
  test.setTimeout(45_000);
  await createTestGroup(page, `Bulk scoring ${Date.now()}`);
  await addGuestPlayersToRoster(page, Array.from({ length: 7 }, (_, i) => `Batch Guest ${i + 1}`));
  await page.getByTestId("start-new-session-button").click();
  await page.getByTestId("select-normal-session-button").click();
  await page.getByRole("button", { name: "Select All", exact: true }).click();
  await page.getByTestId("continue-to-pairings-button").click();
  await page.getByTestId("start-session-button").click();
  // Exercise proposal preparation with the authorized session reused by the action.
  const reshuffle = page.getByTestId("reshuffle-matchups-button");
  await expect(reshuffle).toBeEnabled();
  const proposalResponse = page.waitForResponse(response => response.request().method() === "POST" && response.url() === page.url());
  await reshuffle.click();
  expect((await proposalResponse).ok()).toBe(true);
  await page.getByRole("button", { name: "Start Round", exact: true }).click();
  const confirmBtn = page.getByRole("button", { name: "Confirm & Start", exact: true });
  if (await confirmBtn.isVisible({ timeout: 1500 }).catch(() => false)) {
    await confirmBtn.click();
  }
  await expect(page.getByRole("heading", { name: "Round 1", exact: true })).toBeVisible();
  await expect(page.getByRole("spinbutton", { name: "Court 1 Team 1 score", exact: true })).toBeVisible();
  const stale = await page.context().newPage();
  try {
    await stale.goto(page.url());
    await expect(stale.getByRole("heading", { name: "Round 1", exact: true })).toBeVisible();
    for (const [tab, score] of [[page, "7"], [stale, "9"]] as const) {
      for (let court = 1; court <= 2; court++) {
        await tab.getByRole("spinbutton", { name: `Court ${court} Team 1 score`, exact: true }).fill("11");
        await tab.getByRole("spinbutton", { name: `Court ${court} Team 2 score`, exact: true }).fill(score);
      }
    }
    await page.getByTestId("save-all-scores-button").click();
    for (let court = 1; court <= 2; court++) await expect(page.getByTestId(`court-match-${court}`).getByText("Final", { exact: true })).toBeVisible();
    await page.reload();
    for (let court = 1; court <= 2; court++) {
      await expect(page.getByRole("spinbutton", { name: `Court ${court} Team 2 score`, exact: true })).toHaveValue("7");
      await expect(page.getByTestId(`court-match-${court}`).getByText("Final", { exact: true })).toBeVisible();
    }
    await stale.getByTestId("save-all-scores-button").click();
    await expect(stale.getByRole("alert").filter({ hasText: /match changed/i })).toBeVisible();
    await expect(stale.getByRole("spinbutton", { name: "Court 1 Team 2 score", exact: true })).toHaveValue("9");
    await stale.reload();
    for (let court = 1; court <= 2; court++) await expect(stale.getByRole("spinbutton", { name: `Court ${court} Team 2 score`, exact: true })).toHaveValue("7");
    await page.getByTestId("save-and-start-next-round-button").click();
    await expect(page.getByRole("heading", { name: "Round 2", exact: true })).toBeVisible();
  } finally { await stale.close(); }
});
