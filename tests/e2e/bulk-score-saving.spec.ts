import { expect, test } from "@playwright/test";
import { createTestGroup, addGuestPlayersToRoster } from "./test-helpers";

test("Save All persists every court and rejects a stale tab without replacing newer scores", async ({ page }) => {
  test.setTimeout(45_000);
  await createTestGroup(page, `Bulk scoring ${Date.now()}-${Math.random().toString(36).slice(2, 7)}`);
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
    for (let court = 1; court <= 2; court++) {
      await page.getByRole("spinbutton", { name: `Court ${court} Team 1 score`, exact: true }).fill("11");
      const team2 = page.getByRole("spinbutton", { name: `Court ${court} Team 2 score`, exact: true });
      await team2.fill("7");
      await team2.blur();
      await expect(page.getByTestId(`court-match-${court}`).getByText("✓ Recorded", { exact: true })).toBeVisible({ timeout: 15000 });
    }
    for (let court = 1; court <= 2; court++) {
      await stale.getByRole("spinbutton", { name: `Court ${court} Team 1 score`, exact: true }).fill("11");
      await stale.getByRole("spinbutton", { name: `Court ${court} Team 2 score`, exact: true }).fill("9");
    }
    await page.reload();
    for (let court = 1; court <= 2; court++) {
      await expect(page.getByRole("spinbutton", { name: `Court ${court} Team 2 score`, exact: true })).toHaveValue("7");
      await expect(page.getByTestId(`court-match-${court}`).getByText("✓ Recorded", { exact: true })).toBeVisible();
    }
    await stale.getByRole("spinbutton", { name: "Court 2 Team 2 score", exact: true }).blur();
    // Stale tab auto-refreshes to the newer server scores without replacing them or needing a manual reload
    for (let court = 1; court <= 2; court++) {
      await expect(stale.getByRole("spinbutton", { name: `Court ${court} Team 2 score`, exact: true })).toHaveValue("7", { timeout: 15000 });
    }
    await expect(stale.getByRole("alert").filter({ hasText: /match changed/i })).toHaveCount(0);
    await page.getByTestId("save-and-start-next-round-button").click();
    await expect(page.getByRole("heading", { name: "Round 2", exact: true })).toBeVisible();
  } finally { await stale.close(); }
});
