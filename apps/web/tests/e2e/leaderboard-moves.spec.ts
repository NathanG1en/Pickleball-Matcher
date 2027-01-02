import { expect, test } from "@playwright/test";
import postgres from "postgres";
import { addGuestPlayersToRoster, createTestGroup } from "./test-helpers";

test("leaderboard rows slide to their new places once after the order changes", async ({ page }) => {
  const { groupId } = await createTestGroup(page, `Who Moved ${Date.now()}`);
  await addGuestPlayersToRoster(page, ["Ana", "Ben"]);

  const sql = postgres(process.env.TEST_DATABASE_URL!, { max: 1, prepare: false });
  const rate = (name: string, rating: number) => sql`
    update competitors set rating = ${rating}, rated_games_played = 6
    where id = (select competitor_id from players where group_id = ${groupId} and name = ${name})
  `;
  const rows = page.getByTestId("group-leaderboard-list").locator("[data-player-id]");
  const movingRows = () => rows.evaluateAll(all => all.filter(row => row.getAnimations().some(a => !(a instanceof CSSTransition))).length);

  try {
    await rate("Ana", 4);
    await rate("Ben", 3);
    await page.goto(`/g/${groupId}?tab=leaderboard`);
    await expect(rows.first()).toContainText("Ana");
    const remembered = () => page.evaluate(id => localStorage.getItem(`pickleball:leaderboard:${id}`), groupId);
    await expect.poll(remembered).not.toBeNull();
    const firstOrder = await remembered();

    await rate("Ben", 5);
    await page.reload();
    await expect(rows.first()).toContainText("Ben");
    await expect.poll(movingRows, { intervals: [50] }).toBe(2);
    expect(await remembered()).not.toBe(firstOrder);

    // Seen once, it stays still.
    await page.reload();
    await expect(rows.first()).toContainText("Ben");
    await page.waitForTimeout(500);
    expect(await movingRows()).toBe(0);
  } finally {
    await sql.end();
  }
});
