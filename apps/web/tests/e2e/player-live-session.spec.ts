import { test, expect } from "@playwright/test";
import { createAndSignInPlayer, createTestGroup, addGuestPlayersToRoster, dismissHomeRecapPortal } from "./test-helpers";

test("players follow a live session without reloading and always see where they play", async ({ page, browser }) => {
  test.setTimeout(120_000);
  const groupName = `Player Live ${Date.now()}`;
  const { groupId } = await createTestGroup(page, groupName);

  // Organizer pre-adds regulars as guests, including Alice.
  await addGuestPlayersToRoster(page, ["Alice Ace", "Bob", "Cara", "Dan", "Eve", "Finn"]);

  // A player with an account joins through the invite link.
  const playerContext = await browser.newContext();
  const player = await playerContext.newPage();
  await createAndSignInPlayer(player);
  await player.goto(`/g/${groupId}/join`);
  await player.getByRole("button", { name: "Join Group Now" }).click();
  await expect(player).toHaveURL(new RegExp(`/g/${groupId}$`));

  // A signed-out visitor opening the invite link sees Sign in and Create account only (no guest join).
  const visitorContext = await browser.newContext();
  const visitor = await visitorContext.newPage();
  await visitor.goto(`/g/${groupId}/join`);
  await expect(visitor.getByRole("main").getByRole("link", { name: "Sign in", exact: true })).toBeVisible();
  await expect(visitor.getByRole("main").getByRole("link", { name: "Create account", exact: true })).toBeVisible();
  await expect(visitor.getByText("Quick Guest Join")).toHaveCount(0);

  // Roster has 8 players (host + 6 guests + player).
  await page.reload();
  await expect(page.getByRole("heading", { name: /Roster \(/ })).toContainText("Roster (8)");
  await expect(page.getByRole("list", { name: "Roster players" }).getByText("Alice Ace", { exact: true })).toHaveCount(1);

  // Organizer starts a session; the player watches the session page.
  await page.getByTestId("start-new-session-button").click();
  await page.getByTestId("select-normal-session-button").click();
  await page.getByRole("button", { name: "Select All", exact: true }).click();
  await expect(page.locator("text=8 players · 2 courts")).toBeVisible();
  await page.click("button[data-testid='continue-to-pairings-button']");
  await page.click("button:has-text('Start Session')");
  await expect(page).toHaveURL(/\/sessions\/session_/);
  const sessionPath = new URL(page.url()).pathname;

  await player.goto(sessionPath);
  await expect(player.getByText("Waiting for Next Round")).toBeVisible();
  // The player's page takes each change in place (#233): no server re-render of the page.
  let pageRefreshes = 0;
  player.on("request", (request) => {
    if (request.headers()["rsc"] === "1" && new URL(request.url()).pathname === sessionPath) pageRefreshes += 1;
  });

  await page.click("button:has-text('Start Round')");
  const confirm = page.locator("button:has-text('Confirm & Start')");
  if (await confirm.isVisible({ timeout: 2000 }).catch(() => false)) await confirm.click();
  await expect(page.locator("input[aria-label='Court 1 Team 1 score']")).toBeVisible();

  // No reload: the player's page catches up on its own and pins their assignment.
  const viewerCard = player.getByTestId("viewer-round-card");
  await expect(viewerCard).toBeVisible({ timeout: 15_000 });
  await expect(viewerCard).toContainText(/You're on Court [12]/);
  await expect(player.locator("[data-viewer-team='true']")).toHaveCount(1);

  // A saved score reaches the player too.
  await page.locator("input[aria-label='Court 1 Team 1 score']").fill("11");
  const c1Team2 = page.locator("input[aria-label='Court 1 Team 2 score']");
  await c1Team2.fill("6");
  await c1Team2.blur();
  await expect(page.locator("[data-testid='court-match-1'] >> text=✓ Recorded")).toBeVisible();
  await expect(player.getByTestId("court-match-1").getByText("✓ Recorded")).toBeVisible({ timeout: 15_000 });
  expect(pageRefreshes).toBe(0);

  // Home is one tap from the court for the player, and signed-out visitors see the welcome screen and are sent to sign in when opening a private group.
  await player.goto("/");
  await dismissHomeRecapPortal(player);
  const liveLink = player.getByTestId("home-live-session");
  await expect(liveLink).toContainText(groupName);
  await expect(liveLink).toHaveAttribute("href", sessionPath);
  await visitor.goto("/");
  await expect(visitor.getByRole("link", { name: "Sign In to Play →", exact: true })).toBeVisible();
  await expect(visitor.getByRole("heading", { name: "Your groups" })).toHaveCount(0);
  await visitor.goto(`/g/${groupId}`);
  await expect(visitor).toHaveURL(`/player-login?next=${encodeURIComponent(`/g/${groupId}`)}`);

  // Ending the session reaches a player watching it, without a reload, and shows the summary.
  await player.goto(sessionPath);
  await expect(player.getByTestId("viewer-round-card")).toBeVisible();
  await page.goto(`/g/${groupId}`);
  await page.getByTestId("end-session-now-button").click();
  await page.getByTestId("confirm-end-session-now").click();
  await expect(page.getByTestId("active-session-card")).toHaveCount(0);
  await expect(player.getByTestId("completed-session-full-view")).toBeVisible({ timeout: 15_000 });

  await playerContext.close();
  await visitorContext.close();
});

test("a player can head home early, is warned before leaving the group mid-game, and shared links keep their group", async ({ page, browser }) => {
  test.setTimeout(150_000);
  const groupName = `Head Home ${Date.now()}`;
  const { groupId } = await createTestGroup(page, groupName);
  // Nine players on two courts, so one leaving still fills both courts.
  await addGuestPlayersToRoster(page, ["Bea", "Cal", "Dot", "Eli", "Fay", "Gus", "Hal"]);
  const playerContext = await browser.newContext();
  const player = await playerContext.newPage();
  const jordan = await createAndSignInPlayer(player);
  await player.goto(`/g/${groupId}/join`);
  await player.getByRole("button", { name: "Join Group Now" }).click();
  await expect(player).toHaveURL(new RegExp(`/g/${groupId}$`));

  await page.goto(`/g/${groupId}`);
  await page.getByTestId("start-new-session-button").click();
  await page.getByTestId("select-normal-session-button").click();
  await page.getByRole("button", { name: "Select All", exact: true }).click();
  await expect(page.locator("text=9 players ·")).toBeVisible();
  await page.click("button[data-testid='continue-to-pairings-button']");
  await page.click("button:has-text('Start Session')");
  await expect(page).toHaveURL(/\/sessions\/session_/);
  const sessionPath = new URL(page.url()).pathname;
  await page.click("button:has-text('Start Round')");
  const confirm = page.locator("button:has-text('Confirm & Start')");
  if (await confirm.isVisible({ timeout: 2000 }).catch(() => false)) await confirm.click();
  await expect(page.locator("input[aria-label='Court 1 Team 1 score']")).toBeVisible();

  // The player says they're heading home after this round.
  await player.goto(sessionPath);
  await player.getByTestId("leave-after-game-button").click();
  await expect(player.getByTestId("my-attendance")).toContainText("You're out from Round 2");
  await expect(player.getByTestId("stay-in-session-button")).toBeVisible();

  // Leaving the whole group mid-game warns about the live session.
  await player.goto(`/g/${groupId}`);
  await player.getByRole("button", { name: "Group options" }).click();
  await player.getByTestId("leave-group-menu-item").click();
  await expect(player.getByTestId("leave-group-live-warning")).toContainText("A session is running");
  await player.getByRole("alertdialog").getByRole("button", { name: "Cancel" }).click();

  // The organizer's open page was built before the player left; starting the next round
  // names who left, refreshes, and the retry leaves them out.
  for (const court of [1, 2]) {
    await page.locator(`input[aria-label='Court ${court} Team 1 score']`).fill("11");
    const team2 = page.locator(`input[aria-label='Court ${court} Team 2 score']`);
    await team2.fill(String(4 + court));
    await team2.blur();
    await expect(page.getByTestId(`court-match-${court}`)).toContainText("✓ Recorded", { timeout: 15_000 });
  }
  const stale = page.getByRole("alert").filter({ hasText: `out of date: ${jordan.name} left` });
  const round2 = page.getByRole("heading", { name: "Round 2", exact: true });
  // Round 2 shows as soon as it's tapped and is undone if the server refuses. Only the updated
  // lineup sits nobody (eight players, two courts), so wait for that or the refusal.
  const nobodySits = page.getByText(/^Sitting:\s*None$/);
  await page.getByTestId("save-and-start-next-round-button").click();
  await expect(stale.or(nobodySits).first()).toBeVisible({ timeout: 15_000 });
  if (await stale.isVisible()) {
    await expect(page.getByTestId("save-and-start-next-round-button")).toBeEnabled({ timeout: 15_000 });
    await page.getByTestId("save-and-start-next-round-button").click();
  }
  await expect(round2).toBeVisible({ timeout: 15_000 });
  await expect(nobodySits).toBeVisible({ timeout: 15_000 });
  await expect(stale).toHaveCount(0);
  await expect(page.locator("[data-testid^='court-match-']").filter({ hasText: jordan.name })).toHaveCount(0);

  // A signed-in non-member opening the session link is offered the join page, then lands on the session.
  const outsiderContext = await browser.newContext();
  const outsider = await outsiderContext.newPage();
  await createAndSignInPlayer(outsider);
  await outsider.goto(sessionPath);
  await expect(outsider).toHaveURL(new RegExp(`/g/${groupId}/join\\?next=`));
  await outsider.getByRole("button", { name: "Join Group Now" }).click();
  await expect(outsider).toHaveURL(sessionPath);

  // An existing member opening the same invitation link continues straight to its destination.
  await outsider.goto(`/g/${groupId}/join?next=${encodeURIComponent(sessionPath)}`);
  await expect(outsider).toHaveURL(sessionPath);

  // A signed-out visitor is sent to sign in, which returns to the link, without a redundant join link.
  const anonContext = await browser.newContext();
  const anon = await anonContext.newPage();
  await anon.goto(sessionPath);
  await expect(anon).toHaveURL(`/player-login?next=${encodeURIComponent(sessionPath)}`);
  await expect(anon.getByRole("heading", { name: "Player Sign In" })).toBeVisible();
  await expect(anon.getByTestId("login-join-group-link")).toHaveCount(0);

  await playerContext.close();
  await outsiderContext.close();
  await anonContext.close();
});
