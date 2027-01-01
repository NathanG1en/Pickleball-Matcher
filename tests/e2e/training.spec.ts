import { test, expect } from "@playwright/test";
import { createTestGroup } from "./test-helpers";

test("records solo and group challenge attempts and displays personal bests", async ({ page }) => {
  test.setTimeout(45_000);
  const { groupId } = await createTestGroup(page, `Training Group ${Date.now()}-${Math.random().toString(36).slice(2, 7)}`);

  // Navigate to training via nav link
  await page.getByRole("link", { name: "Training", exact: true }).first().click();
  await expect(page).toHaveURL(/\/training/);
  await expect(page.getByRole("heading", { name: "Training & Challenges", exact: true })).toBeVisible();

  // Before any drills are logged, Practice Profile links straight to the Drill Library
  const initialPractice = page.getByTestId("practice-profile");
  await initialPractice.getByTestId("practice-profile-toggle").click();
  await initialPractice.getByRole("link", { name: "View Drills" }).click();
  await expect(page).toHaveURL(/\/training\?tab=library$/);

  // Find the Cross-Court Dinking card (active in both default templates and 202611300002 migration)
  const wallCard = page.getByTestId("challenge-card-ch_crosscourt_dink_streak");
  await expect(wallCard).toBeVisible();

  // Verify that the drill card in the library has the + Log Attempt button
  await expect(wallCard.getByRole("button", { name: "+ Log Attempt" })).toBeVisible();

  // Navigate to drill page via drill title link to record an attempt
  await wallCard.getByRole("heading").getByRole("link").click();
  await expect(page).toHaveURL(/\/training\/drills\/ch_crosscourt_dink_streak/);

  // Record an attempt directly from the drill page
  await page.getByRole("button", { name: "+ Record Attempt" }).click();
  await page.locator("input[type='number']").fill("42");
  await page.getByRole("button", { name: "Save Attempt" }).click();

  // Verify personal best updates on drill page
  await expect(page.getByTestId("drill-trend-headline")).toContainText("Starting point: 42 dinks");
  await expect(page.getByTestId("personal-best-1")).toContainText("42");

  // Undo the attempt
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(page.getByText("Attempt removed.")).toBeVisible();

  // Save it again
  await page.getByRole("button", { name: "Save Attempt" }).click();
  await expect(page.getByTestId("drill-trend-headline")).toContainText("Starting point: 42 dinks");
  await expect(page.getByTestId("personal-best-1")).toContainText("42");
  await expect(page.getByTestId("personal-best-1").getByRole("img", { name: "Personal best" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Attempts" })).toBeVisible();

  // Return to training hub and switch to Drill Library: drill card now shows PB and drill page link
  await page.getByRole("link", { name: "Back to training" }).click();
  await expect(page).toHaveURL(/\/training$/);
  await page.getByTestId("tab-drill-library").click();
  await expect(wallCard.getByText("42 dinks").first()).toBeVisible();
  await expect(wallCard.getByRole("link", { name: /drill page$/i }).first()).toBeVisible();

  // Category and skill level filters apply in place: the URL updates and other drills are hidden
  await page.getByTestId("drill-filter-btn").click();
  const filters = page.getByTestId("drill-filters");
  await filters.getByRole("button", { name: "Serving", exact: true }).click();
  await expect(page).toHaveURL(/category=serving/);
  await expect(filters.getByRole("button", { name: "Serving", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(wallCard).toBeHidden();
  await filters.getByRole("button", { name: "All Drills", exact: true }).click();
  await expect(wallCard).toBeVisible();

  const levelFilters = page.getByTestId("drill-level-filters");
  await levelFilters.getByRole("button", { name: "Beginner", exact: true }).click();
  await expect(page).toHaveURL(/level=beginner/);
  await expect(levelFilters.getByRole("button", { name: "Beginner", exact: true })).toHaveAttribute("aria-pressed", "true");
  await levelFilters.getByRole("button", { name: "All Levels", exact: true }).click();
  await expect(page).not.toHaveURL(/level=/);

  // The owner's Practice Profile under Your Training scores the logged skill and links into filtered training
  await page.goto("/training");
  const practice = page.getByTestId("practice-profile");
  await expect(practice).toBeVisible();
  // Collapsed by default: the summary shows, the skill list is hidden until opened
  await expect(practice.getByTestId("practice-profile-summary")).toContainText("1 of 6 skills practiced");
  await expect(practice.getByTestId("practice-skill-dinking")).toBeHidden();
  await practice.getByTestId("practice-profile-toggle").click();
  // Opening plays the reveal animation, and it replays on every reopen
  const runningReveal = () =>
    practice.evaluate((el) => el.getAnimations({ subtree: true }).filter((a) => a instanceof CSSAnimation && a.playState === "running").length);
  await expect.poll(runningReveal, { timeout: 1000 }).toBeGreaterThan(0);
  await expect.poll(runningReveal, { timeout: 4000 }).toBe(0);
  await practice.getByTestId("practice-profile-toggle").click();
  await page.waitForTimeout(100);
  await practice.getByTestId("practice-profile-toggle").click();
  await expect.poll(runningReveal, { timeout: 1000 }).toBeGreaterThan(0);
  await expect(practice.getByTestId("practice-skill-dinking")).toContainText("log");
  await expect(practice.getByTestId("practice-skill-serving")).toContainText("Not practiced in 30 days");
  await practice.getByTestId("practice-skill-dinking").click();
  await expect(page).toHaveURL(/\/training\?category=dinking$/);
  await expect(page.getByTestId("drill-filters").getByRole("button", { name: "Dinking", exact: true })).toHaveAttribute("aria-pressed", "true");

  // Navigate back to group and publish a weekly training plan
  await page.goto(`/g/${groupId}`);
  await page.getByRole("tab", { name: "Activity" }).click();
  const trainingCard = page.getByTestId("weekly-training-card");
  await expect(trainingCard).toBeVisible();
  await trainingCard.getByRole("link", { name: "Create Weekly Plan →" }).click();
  await expect(page).toHaveURL(new RegExp(`/g/${groupId}/training/plan/new`));

  // Publish plan
  await page.getByRole("button", { name: "Publish Weekly Plan →" }).click();
  await expect(page).toHaveURL(new RegExp(`/g/${groupId}$`));

  // Verify published plan is displayed on dashboard and navigate to group's weekly drills
  await page.getByRole("tab", { name: "Activity" }).click();
  await expect(trainingCard.getByText(/Week of .+ Training/)).toBeVisible();
  await trainingCard.getByRole("link", { name: "Practice Weekly Drills →" }).click();
  await expect(page).toHaveURL(new RegExp(`/training\\?group=${groupId}`));
  await expect(page.getByTestId("group-training-header")).toBeVisible();

  // Test Personal Weekly Training Plan creation directly in place
  await page.goto("/training");
  const personalCard = page.getByTestId("personal-training-plan-card");
  await expect(personalCard).toBeVisible();
  await personalCard.getByTestId("expand-plan-picker-btn").click();
  const pickerSheet = page.getByTestId("pick-focus-drills-sheet");
  await expect(pickerSheet).toBeVisible();
  await pickerSheet.getByRole("button", { name: /^Add .+ to week$/ }).first().click();
  await pickerSheet.getByRole("button", { name: "Close" }).click();
  await expect(personalCard.getByText(/^Week of .+/)).toBeVisible();
  await expect(personalCard.getByRole("heading", { name: "My Training Week" })).toBeVisible();
});

