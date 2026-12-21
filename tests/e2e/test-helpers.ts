import { expect, type Page, type Locator } from "@playwright/test";

export interface TestPlayerAccount {
  username: string;
  name: string;
}

/**
 * Creates and authenticates a fresh player account in the browser session,
 * routing to `/setup` so the user can immediately create a group.
 */
export async function createAndSignInPlayer(
  page: Page,
  options?: { username?: string; name?: string; password?: string; email?: string; keepOnboarding?: boolean }
): Promise<TestPlayerAccount> {
  const ts = Date.now();
  const username = options?.username ?? `user_${ts}_${Math.floor(Math.random() * 1000)}`;
  const name = options?.name ?? `Test Player ${ts}`;
  const password = options?.password ?? "ValidPassword123!";

  if (!options?.keepOnboarding) {
    await page.addInitScript(() => {
      try {
        const key = "pickleball_ui_preferences_v1";
        const existing = window.localStorage.getItem(key);
        const parsed = existing ? JSON.parse(existing) : {};
        if (!parsed.onboardingStatus) {
          window.localStorage.setItem(
            key,
            JSON.stringify({ ...parsed, onboardingStatus: "skipped" }),
          );
        }
      } catch {
        // Ignore storage errors in restricted contexts
      }
    });
  }

  await page.goto("/player-signup?next=%2Fsetup");
  await page.waitForSelector("form[data-hydrated='true']");
  await page.fill("#player-username", username);
  await page.fill("#player-name", name);
  if (options?.email) {
    await page.fill("#player-email", options.email);
  }
  await page.locator("#player-gender").selectOption({ value: "male" });
  await page.fill("#player-password", password);
  await page.fill("#player-confirm-password", password);
  await page.click("button[type='submit']");

  // Wait for client-side navigation to /setup
  await expect(page).toHaveURL(/\/setup/, { timeout: 25000 });
  await expect(page.locator("h1")).toContainText("Create Group");

  return { username, name };
}

/**
 * Helper that signs up a player account and creates a test group on `/setup`.
 */
export async function createTestGroup(
  page: Page,
  groupName: string
): Promise<{ groupName: string; groupId: string; hostName: string; hostUsername: string }> {
  const host = await createAndSignInPlayer(page);
  await page.waitForSelector("form[data-hydrated='true']");
  await page.fill("#group-name", groupName);
  await page.click("button[type='submit']");
  await expect(page).toHaveURL(/\/g\/grp_/, { timeout: 15000 });
  const groupId = page.url().split("/g/")[1].split("/")[0];
  return { groupName, groupId, hostName: host.name, hostUsername: host.username };
}

/**
 * Sets group visibility via the Group Settings modal.
 */
export async function setGroupVisibilityViaSettings(
  page: Page,
  isPublic: boolean,
) {
  await page.getByTestId("group-settings-button").click({ force: true });
  const modal = page.getByRole("dialog");
  await expect(modal).toBeVisible();
  const targetBtn = modal.getByTestId(
    isPublic ? "group-settings-privacy-public-button" : "group-settings-privacy-private-button",
  );
  await targetBtn.click();
  const saveBtn = modal.getByTestId("save-general-settings-button");
  if (await saveBtn.isEnabled()) {
    await saveBtn.click({ force: true });
  }
  await modal.getByRole("button", { name: "Close settings dialog" }).click({ force: true });
  await expect(modal).not.toBeVisible();
}

/** Checks that replay is cosmetic, keyboard accessible, and never stacks motion. */
export async function checkAnimationReplay(
  page: Page,
  art: Locator,
  buttonName: string,
  counter: string,
  { reducedMotion = false, touch = false } = {},
) {
  const button = page.getByRole("button", { name: buttonName, exact: true });
  await expect(button).toBeVisible();
  await expect(button).toHaveAttribute("type", "button");
  const originalUrl = page.url();
  const starts = () => page.evaluate(key => Number(document.documentElement.dataset[key] ?? "0"), counter);
  let expected = await starts();
  let requests = 0;
  const trackRequest = (request: import("@playwright/test").Request) => {
    if (request.method() === "POST") {
      try {
        const parsed = JSON.parse(request.postData() ?? "");
        if (Array.isArray(parsed) && parsed.length === 1 && typeof parsed[0] === "object" && parsed[0] !== null) {
          const keys = Object.keys(parsed[0]);
          if (keys.length === 2 && keys.includes("groupId") && keys.includes("sessionId")) {
            // Ignore background live-sync polling which is not triggered by replay button
            return;
          }
        }
      } catch {
        // Not JSON
      }
      requests++;
    }
  };
  page.on("request", trackRequest);
  try {
    await button.focus();
    await expect(button).toBeFocused();
    expect(await starts()).toBe(expected);
    for (const activation of ["pointer", "Enter", "Space", "rapid"]) {
      if (activation === "pointer") {
        if (touch) await button.tap();
        else await button.click();
      } else if (activation === "rapid") {
        await button.evaluate(element => {
          if (!(element instanceof HTMLButtonElement)) throw new Error("Replay needs a native button");
          element.click();
          element.click();
          element.click();
        });
      } else {
        await button.press(activation);
      }
      if (!reducedMotion) expected++;
      await expect.poll(starts).toBe(expected);
      await expect(art).toHaveAttribute("data-motion", "still");
      expect(await art.evaluate(element => element.getAnimations({ subtree: true }).length)).toBe(0);
    }
    await expect(page).toHaveURL(originalUrl);
    expect(requests).toBe(0);
  } finally {
    page.off("request", trackRequest);
  }
}

/** Samples the browser's actual path while keeping the illustration's layout fixed. */
export async function sampleReplayMotion(art: Locator, movingSelector?: string) {
  const motion = await art.evaluate((element, selector) => {
    const button = element.closest("button");
    if (!button) throw new Error("Expected a replay button");
    button.click();
    const animations = element.getAnimations({ subtree: true });
    if (!animations.length) throw new Error("Expected a replay animation");
    for (const animation of animations) animation.pause();
    const duration = Math.max(...animations.map(animation => Number(animation.effect?.getTiming().duration)));
    const moving = selector ? element.querySelector(selector) : element;
    if (!moving) throw new Error("Expected moving artwork");
    const frames = [0, 0.25, 0.5, 0.75, 0.95].map(progress => {
      for (const animation of animations) animation.currentTime = duration * progress;
      const box = moving.getBoundingClientRect();
      const canvas = element.getBoundingClientRect();
      return { x: box.x, y: box.y, cx: (box.x + box.right) / 2, cy: (box.y + box.bottom) / 2, right: box.right, bottom: box.bottom, canvas: { x: canvas.x, y: canvas.y, right: canvas.right, bottom: canvas.bottom } };
    });
    for (const animation of animations) { animation.currentTime = 0; animation.play(); }
    return { duration, frames };
  }, movingSelector);
  await expect(art).toHaveAttribute("data-motion", "still");
  return motion;
}

export async function openAddPlayerModal(page: Page) {
  const trigger = page.locator("[data-testid='open-add-player-modal-button'][data-hydrated='true']");
  await expect(trigger).toBeVisible({ timeout: 15000 });
  await trigger.click();
  const sheet = page.getByTestId("add-player-sheet");
  await expect(sheet).toBeVisible();
  return sheet;
}

export async function closeAddPlayerModal(page: Page) {
  const sheet = page.getByTestId("add-player-sheet");
  await sheet.getByRole("button", { name: "Close add player dialog", exact: true }).click();
  await expect(sheet).toBeHidden();
}

export async function addRegisteredPlayerToRoster(sheet: Locator, username: string) {
  const input = sheet.locator("#roster-player-username");
  await input.fill(username);
  await input.press("Enter");
  await expect(input).toHaveValue("");
}

export async function addGuestPlayersToRoster(page: Page, names: string[]) {
  const sheet = await openAddPlayerModal(page);
  await sheet.getByRole("tab", { name: "Add Guest", exact: true }).click();
  for (const name of names) {
    await sheet.locator("#guest-player-name").fill(name);
    await sheet.getByRole("button", { name: "+ Add Guest", exact: true }).click();
    await expect(sheet.getByRole("status")).toContainText(`Added ${name}.`, { timeout: 10000 });
    await expect(sheet.locator("#guest-player-name")).toHaveValue("");
  }
  await closeAddPlayerModal(page);
}

/** Opens the shared Add Player or Guest sheet from the Open Play "Checked-in Players" header. */
export async function openSessionAddSheet(page: Page) {
  const trigger = page.getByTestId("open-add-player-sheet-button");
  await expect(trigger).toBeVisible({ timeout: 15000 });
  await trigger.click();
  const sheet = page.getByTestId("add-player-sheet");
  await expect(sheet).toBeVisible();
  return sheet;
}

export async function closeSessionAddSheet(page: Page) {
  await closeAddPlayerModal(page);
}

/** Checks guests into an Open Play session through the shared sheet, then closes it. */
export async function addGuestsToSession(page: Page, names: string[]) {
  const sheet = await openSessionAddSheet(page);
  await sheet.getByRole("tab", { name: "Add Guest", exact: true }).click();
  for (const name of names) {
    await sheet.locator("#guest-name-input").fill(name);
    await sheet.getByRole("button", { name: "+ Add Guest", exact: true }).click();
    await expect(sheet.getByRole("status")).toContainText(`Added ${name}.`, { timeout: 10000 });
    await expect(sheet.locator("#guest-name-input")).toHaveValue("");
  }
  await closeSessionAddSheet(page);
}

/**
 * Asserts the host plus `names` are checked in to an Open Play session. On narrow screens the
 * chip list caps at three rows and folds the rest into "+N more", so it is expanded first.
 */
export async function expectCheckedInPlayers(page: Page, names: string[]) {
  await expect(page.getByRole("heading", { name: `Checked-in Players (${names.length + 1})` })).toBeVisible();
  const attendees = page.getByTestId("open-play-attendees");
  const overflow = page.getByTestId("toggle-checked-in-overflow");
  const allVisible = async () => {
    for (const name of names) if (!(await attendees.getByText(name, { exact: true }).isVisible())) return false;
    return true;
  };
  // The chip list measures itself after render, so wait until it has either shown
  // everyone or folded the rest behind the toggle.
  await expect.poll(async () => (await overflow.isVisible()) || (await allVisible())).toBe(true);
  if ((await overflow.isVisible()) && (await overflow.getAttribute("aria-expanded")) !== "true") await overflow.click();
  for (const name of names) {
    await expect(attendees.getByText(name, { exact: true })).toBeVisible();
  }
}

/** Checks an existing group member into an Open Play session from the "In This Group" section. */
export async function addMemberToSession(page: Page, name: string) {
  const sheet = await openSessionAddSheet(page);
  await sheet.locator("#roster-player-username").fill(name);
  const row = sheet.getByTestId("add-sheet-group-members").getByRole("listitem").filter({ hasText: name });
  await row.getByRole("button", { name: "+ Add", exact: true }).click();
  await expect(row.getByRole("button", { name: /Added/ })).toBeDisabled();
  await closeSessionAddSheet(page);
}

/**
 * Dismisses the first-launch Pickleball Recap portal on `/` if it is present
 * for a newly signed-in player so home-page assertions can interact with the page.
 */
export async function dismissHomeRecapPortal(page: Page) {
  const portal = page.getByTestId("home-recap-portal");
  if ((await portal.count()) === 0) return;
  const skipBtn = portal.getByRole("button", { name: "Go to Home" });
  await expect(skipBtn).toBeEnabled({ timeout: 5000 });
  await skipBtn.click();
  await expect(portal).toBeHidden({ timeout: 5000 });
}

