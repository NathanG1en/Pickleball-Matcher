import { test, expect } from "@playwright/test";
import { createTestGroup } from "./test-helpers";

for (const surface of ["session", "dashboard"] as const) {
  test(`Open Play completion from ${surface} succeeds without a chemistry replay error`, async ({ page }, testInfo) => {
    test.setTimeout(45_000);
    const { groupId } = await createTestGroup(page, `Completion regression ${Date.now()}`);
    await page.getByTestId("start-new-session-button").click();
    await page.getByTestId("select-open-play-button").click();
    await page.getByTestId("start-open-play-button").click();
    await expect(page).toHaveURL(/\/sessions\/session_/);
    const sessionUrl = page.url();
    if (surface === "dashboard") {
      await page.goto(`/g/${groupId}`);
      // Ending from the dashboard asks first.
      await page.getByTestId("end-session-now-button").click();
      await page.getByTestId("confirm-end-session-now").click();
    } else {
      await page.getByTestId("session-options-menu-button").click();
      await page.getByTestId("end-session-menu-item").click();
      await page.getByTestId("confirm-end-session-button").click();
    }
    const replayError = page.getByRole("alert").filter({ hasText: "Chemistry replay requires a transaction" });
    // Capture the actual pre-fix symptom if it appears; the success assertion must still fail.
    await expect.poll(async () => {
      if (await replayError.count()) return true;
      return surface === "dashboard"
        ? await page.getByTestId("end-session-now-button").count() === 0
        : await page.getByTestId("completed-session-full-view").count() > 0;
    }).toBe(true);
    await page.screenshot({ path: testInfo.outputPath("completion-result.png"), fullPage: true });
    await expect(replayError).toHaveCount(0);
    await page.goto(sessionUrl);
    await expect(page.getByTestId("completed-session-full-view")).toBeVisible();
    await page.getByTestId("session-options-menu-button").click();
    await expect(page.getByTestId("end-session-menu-item")).toHaveCount(0);
  });
}
