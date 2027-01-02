import { expect, test } from "@playwright/test";
import postgres from "postgres";
import { addGuestPlayersToRoster, createTestGroup } from "./test-helpers";

test("leaderboard rows slide to their new places once after the order changes", async ({ page }) => {
  test.slow();
  const { groupId } = await createTestGroup(page, `Who Moved ${Date.now()}`);
  await addGuestPlayersToRoster(page, ["Ana", "Ben"]);

  const sql = postgres(process.env.TEST_DATABASE_URL!, { max: 1, prepare: false });
  const rate = (ana: number, ben: number) => sql`
    update competitors c
    set rating = case p.name when 'Ana' then ${ana}::double precision else ${ben}::double precision end, rated_games_played = 6
    from players p
    where p.competitor_id = c.id and p.group_id = ${groupId} and p.name in ('Ana', 'Ben')
  `;
  const rows = page.getByTestId("group-leaderboard-list").locator("[data-player-id]");
  const movingRows = () => rows.evaluateAll(all => all.filter(row => row.getAnimations().some(a => !(a instanceof CSSTransition))).length);
  const storageKey = `pickleball:leaderboard:${groupId}`;
  const remembered = () => page.evaluate(key => localStorage.getItem(key), storageKey);
  const expectOrder = (names: string[]) => expect(rows).toContainText(names, { timeout: 2_000 });

  try {
    // Specs running beside this one replay every competitor's rating from real games. These two
    // have none, so a replay takes them off the leaderboard: start over when that happens.
    await expect(async () => {
      await page.evaluate(key => localStorage.removeItem(key), storageKey);
      await rate(4, 3);
      await page.goto(`/g/${groupId}?tab=leaderboard`);
      await expectOrder(["Ana", "Ben"]);
      await expect.poll(remembered, { timeout: 2_000 }).not.toBeNull();
      const firstOrder = await remembered();

      await rate(4, 5);
      await page.reload();
      await expectOrder(["Ben", "Ana"]);
      await expect.poll(movingRows, { intervals: [50], timeout: 2_000 }).toBe(2);
      expect(await remembered()).not.toBe(firstOrder);

      // Seen once, it stays still.
      await page.reload();
      await expectOrder(["Ben", "Ana"]);
      await page.waitForTimeout(500);
      expect(await movingRows()).toBe(0);
    }).toPass({ timeout: 90_000 });
  } finally {
    await sql.end();
  }
});
