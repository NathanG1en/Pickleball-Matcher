import { expect, test } from "@playwright/test";
import {
  createAndSignInPlayer,
  createTestGroup,
  setGroupVisibilityViaSettings,
} from "./test-helpers";

test.describe("Court Polls E2E", () => {
  test("host creates and publishes a poll, eligible player suggests and votes, outsider is blocked, host confirms and deletes", async ({
    browser,
  }) => {
    test.setTimeout(90_000);
    const hostContext = await browser.newContext();
    const playerContext = await browser.newContext();
    const outsiderContext = await browser.newContext();

    const hostPage = await hostContext.newPage();
    const playerPage = await playerContext.newPage();
    const outsiderPage = await outsiderContext.newPage();

    try {
      const { groupId } = await createTestGroup(hostPage, `Poll Club ${Date.now()}-${Math.random().toString(36).slice(2, 7)}`);
      await setGroupVisibilityViaSettings(hostPage, true);

      // Eligible player signs up and joins the public group
      const player = await createAndSignInPlayer(playerPage, {
        name: "Poll Voter",
      });
      await playerPage.goto(`/g/${groupId}/join`);
      await playerPage.getByRole("button", { name: /Join Group/i }).click();
      await expect(playerPage).toHaveURL(new RegExp(`/g/${groupId}`), { timeout: 15000 });

      // Outsider signs up without joining the group
      await createAndSignInPlayer(outsiderPage, {
        name: "Poll Outsider",
      });

      // Host opens Polls tab and creates a new court poll via the type picker sheet
      await hostPage.goto(`/g/${groupId}?tab=polls`);
      await expect(hostPage.getByTestId("group-polls-card")).toBeVisible();
      await hostPage.getByTestId("create-court-poll-link").click();
      await expect(hostPage.getByTestId("new-poll-type-sheet")).toBeVisible();
      await hostPage.getByTestId("select-vote-poll-button").click();
      await expect(hostPage).toHaveURL(new RegExp(`/g/${groupId}/polls/new\\?type=vote`));
      await hostPage.waitForSelector("form[data-hydrated='true']");

      await hostPage.fill("#poll-title", "Saturday Morning Courts");
      await hostPage.getByLabel("Court 1 name").fill("NC State");
      await hostPage.getByLabel("Court 2 name").fill("Courtyards @ Oak");
      await expect(hostPage.getByTestId("invite-everyone-button")).toContainText("Everyone (2)");
      await hostPage.getByTestId("invite-specific-button").click();
      await expect(hostPage.getByText(player.name)).toBeVisible();
      await hostPage.getByTestId("invite-everyone-button").click();

      await hostPage.getByTestId("publish-and-notify-button").click();
      await expect(hostPage).toHaveURL(new RegExp(`/g/${groupId}/polls/poll_`), {
        timeout: 15000,
      });
      const pollUrl = hostPage.url();

      // Eligible player sees the active poll on both the Home screen and Group Dashboard overview
      await playerPage.goto("/");
      await expect(playerPage.getByTestId("home-court-polls")).toBeVisible({ timeout: 15000 });
      await expect(playerPage.getByTestId("home-court-polls")).toContainText("Saturday Morning Courts");

      await playerPage.goto(`/g/${groupId}`);
      await expect(playerPage.getByTestId("group-active-poll-banner")).toBeVisible({ timeout: 15000 });
      await expect(playerPage.getByTestId("group-active-poll-banner")).toContainText("Saturday Morning Courts");

      // Eligible player opens the poll, suggests a court, and saves a multi-court vote
      await playerPage.goto(pollUrl);
      await playerPage.waitForSelector("[data-hydrated='true']");
      await expect(playerPage.getByRole("heading", { name: "Saturday Morning Courts" })).toBeVisible();

      await playerPage.getByTestId("toggle-suggest-court-button").click();
      await playerPage.getByTestId("suggest-court-name-input").fill("McCrimmon Pkwy");
      await playerPage.getByTestId("submit-suggest-court-button").click();
      await expect(playerPage.getByText("Added McCrimmon Pkwy to the poll.")).toBeVisible({ timeout: 15000 });

      // Also check NC State in addition to auto-selected McCrimmon Pkwy
      await playerPage.getByLabel("NC State").check();
      await playerPage.getByTestId("save-poll-response-button").click();
      await expect(playerPage.getByTestId("save-poll-response-button")).toContainText("Response saved", { timeout: 15000 });
      await expect(playerPage.getByText(/1 of 2 responded/)).toBeVisible();

      // Player suggests an alternate time, toggles their vote on it, then removes it
      await playerPage.getByTestId("suggest-new-time-button").first().click();
      await expect(playerPage.getByTestId("suggest-time-inline-form")).toBeVisible();
      await playerPage.getByTestId("submit-suggest-time-button").click();
      const suggestedTime = playerPage.locator("[data-testid^='time-suggestion-']");
      await expect(suggestedTime).toHaveCount(1, { timeout: 15000 });
      await expect(suggestedTime).toContainText("Suggested by");
      const timeVote = playerPage.locator("[data-testid^='vote-time-suggestion-']");
      const votedBefore = await timeVote.getAttribute("aria-pressed");
      await timeVote.click();
      await expect(timeVote).toHaveAttribute("aria-pressed", votedBefore === "true" ? "false" : "true", {
        timeout: 15000,
      });
      await playerPage.locator("[data-testid^='delete-time-suggestion-']").click();
      await expect(suggestedTime).toHaveCount(0, { timeout: 15000 });

      // Outsider is blocked from viewing the poll
      await outsiderPage.goto(pollUrl);
      await expect(outsiderPage.getByTestId("poll-access-denied")).toBeVisible();
      await expect(outsiderPage.getByRole("heading", { name: "Poll unavailable" })).toBeVisible();

      // Host reloads, taps voter avatar stack to open the voter bottom sheet, confirms McCrimmon Pkwy, and deletes the poll
      await hostPage.reload();
      await hostPage.waitForSelector("[data-hydrated='true']");
      const voterStackTrigger = hostPage.locator("[data-testid^='court-option-voters-']").first();
      await expect(voterStackTrigger).toBeVisible();
      await voterStackTrigger.click();
      const voterSheet = hostPage.getByTestId("voter-list-sheet");
      await expect(voterSheet).toBeVisible();
      await expect(voterSheet).toContainText(player.name);
      await hostPage.getByTestId("close-voter-list-sheet").click();
      await expect(voterSheet).toBeHidden();

      await hostPage.getByTestId("open-confirm-venue-button").click();
      const confirmPanel = hostPage.getByTestId("host-confirm-panel");
      await confirmPanel.getByLabel(/McCrimmon Pkwy/).check();
      await hostPage.getByTestId("confirm-and-notify-button").click();

      const banner = hostPage.getByTestId("confirmed-court-banner");
      await expect(banner).toBeVisible({ timeout: 15000 });
      await expect(banner).toContainText("Confirmed Court: McCrimmon Pkwy");

      await hostPage.getByTestId("poll-options-menu-button").click();
      await hostPage.getByTestId("delete-poll-button").click();
      await hostPage.getByTestId("confirm-delete-poll-button").click();
      await expect(hostPage).toHaveURL(new RegExp(`/g/${groupId}\\?tab=polls`), {
        timeout: 15000,
      });
    } finally {
      await hostContext.close();
      await playerContext.close();
      await outsiderContext.close();
    }
  });
});
