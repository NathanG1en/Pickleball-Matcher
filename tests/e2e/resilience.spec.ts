import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { createTestGroup, openAddPlayerModal, addGuestPlayersToRoster } from "./test-helpers";

test.describe("Resilience and Safe Drafts", () => {
  test("retains unsaved draft scores on validation failure, handles stale versions, and passes a11y audits", async ({
    page,
    context,
  }) => {
    // 1. Create group
    const groupName = `Resilience League ${Date.now()}`;
    await createTestGroup(page, groupName);

    // 2. Add 4 players
    await expect(page.locator("h2:has-text('Roster')")).toBeVisible();
    await addGuestPlayersToRoster(page, ["Harper", "Riley", "Jordan", "Taylor"]);

    // 3. Start a session
    await page.getByTestId("start-new-session-button").click();
    await page.getByTestId("select-normal-session-button").click();
    await page.getByRole("button", { name: "Select All", exact: true }).click();
    await expect(page).toHaveURL(/\/sessions\/new/);

    // Accessibility check on session setup view
    const sessionSetupA11y = await new AxeBuilder({ page })
      .disableRules(["color-contrast"])
      .analyze();
    expect(sessionSetupA11y.violations).toEqual([]);

    await page.click("button[data-testid='continue-to-pairings-button']");
    await page.click("button:has-text('Start Session')");
    await expect(page).toHaveURL(/\/sessions\/session_/);
    const sessionUrl = page.url();

    await page.click("button:has-text('Start Round')");
    const confirmBtn = page.locator("button:has-text('Confirm & Start')");
    if (await confirmBtn.isVisible({ timeout: 1500 }).catch(() => false)) {
      await confirmBtn.click();
    }
    await expect(page.locator("h1")).toContainText("Round 1");

    // Accessibility check on active score entry view
    const scoreEntryA11y = await new AxeBuilder({ page })
      .disableRules(["color-contrast"])
      .analyze();
    expect(scoreEntryA11y.violations).toEqual([]);

    // 5. Safe draft score retention on validation failure (tied scores: 11 - 11)
    const t1Input = page.locator("input[aria-label='Court 1 Team 1 score']");
    const t2Input = page.locator("input[aria-label='Court 1 Team 2 score']");

    await t1Input.fill("11");
    await t2Input.fill("11");

    // The tie is flagged on the card before saving, and advancing stays disabled
    await expect(page.getByTestId("tie-warning-1")).toContainText("cannot end in a tie");
    await expect(page.getByTestId("save-and-start-next-round-button")).toBeDisabled();

    // Assert inputs were NOT wiped out
    await expect(t1Input).toHaveValue("11");
    await expect(t2Input).toHaveValue("11");

    // Fix the score to valid (11 - 9)
    await t2Input.fill("9");
    await t2Input.blur();
    // Wait for this court's Recorded badge.
    await expect(page.getByTestId("court-match-1").getByText("✓ Recorded", { exact: true })).toBeVisible();

    // 6. Stale second tab handling
    const page2 = await context.newPage();
    await page2.goto(sessionUrl);
    await expect(page2.locator("h1")).toContainText("Round 1");

    // Tab 1 advances to Round 2
    await page.getByTestId("save-and-start-next-round-button").click();
    await expect(page.locator("h1")).toContainText("Round 2", { timeout: 15000 });

    // Tab 2 (still on Round 1 view) tries to advance or submit
    await page2.getByTestId("save-and-start-next-round-button").click({ timeout: 3000 });

    // Tab 2 automatically refreshes to Round 2 without requiring a manual page reload
    await expect(page2.locator("h1")).toContainText("Round 2", { timeout: 15000 });
    await expect(page2.getByRole("alert").filter({ hasText: /session changed/i })).toHaveCount(0);

    await page2.close();
  });
});

test("guest roster form has accessible names and passes an accessibility audit", async ({ page }) => {
  await createTestGroup(page, `Guest accessibility ${Date.now()}-${Math.random().toString(36).slice(2, 7)}`);
  await expect(page.getByRole("heading", { name: "Roster (1)" })).toBeVisible();
  const sheet = await openAddPlayerModal(page);
  await sheet.getByRole("tab", { name: "Add Guest", exact: true }).click();
  await expect(sheet.getByRole("textbox", { name: "Guest player name", exact: true })).toBeVisible();
  const skill = sheet.getByRole("slider", { name: "Guest Rating", exact: true });
  await expect(skill).toHaveValue("3.5");
  const audit = await new AxeBuilder({ page }).disableRules(["color-contrast"]).analyze();
  expect(audit.violations).toEqual([]);

  for (const [index, guest] of [
    { name: "Intermediate Guest", tick: "3", rating: /3(\.0)?/ },
    { name: "Competitive Guest", tick: "4", rating: /4(\.0)?/ },
  ].entries()) {
    await sheet.locator(`[data-testid='rating-tick-${guest.tick}']`).click();
    await sheet.getByRole("textbox", { name: "Guest player name", exact: true }).fill(guest.name);
    await sheet.getByRole("button", { name: "+ Add Guest", exact: true }).click();
    await expect(page.getByRole("heading", { name: `Roster (${index + 2})` })).toBeVisible();
    await expect(page.getByRole("listitem").filter({ hasText: guest.name })).toContainText(guest.rating);
  }
});

test("a bottom sheet reopened during its close animation stays open", async ({ page }) => {
  await createTestGroup(page, `Sheet reopen ${Date.now()}-${Math.random().toString(36).slice(2, 7)}`);
  const sheet = await openAddPlayerModal(page);
  await sheet.getByRole("button", { name: "Close add player dialog", exact: true }).click();
  // Reopen while the close animation still runs: wait two frames so the close
  // has started, then dispatch the click, which skips Playwright's wait for the
  // fading backdrop and so lands inside the animation.
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  await page.getByTestId("open-add-player-modal-button").dispatchEvent("click");
  await expect(sheet).toBeVisible();
  // The close animation's end must not hide the sheet that is open again.
  await page.waitForTimeout(1500);
  expect(await sheet.isVisible()).toBe(true);
  await expect(sheet.locator("#roster-player-username")).toBeEditable();
});

test("signed-out home shows a clickable Relly with tagline and working sign-in navigation", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/");
  const relly = page.getByRole("img", { name: "Relly" });
  await expect(relly).toBeVisible();
  await expect(page.getByRole("heading", { name: "Relly" })).toBeVisible();
  await expect(page.getByText("Fair rounds. Fresh partners.")).toBeVisible();
  // Clicking Relly replays his animation without leaving the page or blocking navigation.
  await relly.click();
  await expect(page).toHaveURL(/\/$/);
  const audit = await new AxeBuilder({ page }).include("main").analyze();
  expect(audit.violations).toEqual([]);
  await page.getByRole("link", { name: "Sign In to Play →", exact: true }).click();
  await expect(page).toHaveURL(/\/player-login/);
});

test("signed-out home stays usable with reduced motion", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await expect(page.getByRole("img", { name: "Relly" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Create an Account", exact: true })).toBeVisible();
});
