import postgres from "postgres";
import { afterAll, beforeEach, expect, it } from "vitest";
import { PostgresRepositories } from "@/lib/db/postgres-repositories";
import { competitorMismatches } from "../fixtures/competitor-parity";
import { insertRosterRows } from "../fixtures/competitors";

// #229 step 3: the code, not triggers, creates competitors and deletes the ones nothing uses.
const sql = postgres(process.env.TEST_DATABASE_URL!, { prepare: false, onnotice: () => undefined });
const repository = new PostgresRepositories(sql);
const now = new Date("2026-12-23T12:00:00Z");

const competitorOf = async (table: "players" | "guest_accounts", id: string) =>
  (await sql<{ competitor_id: string }[]>`select competitor_id from ${sql(table)} where id = ${id}`)[0]?.competitor_id;
const competitorExists = async (id: string) =>
  (await sql`select 1 from competitors where id = ${id}`).length === 1;
const guest = (id: string, groupId: string) => ({ id, groupId, name: id, active: true });
const startAt1000 = { initialRating: 1000 };

beforeEach(async () => {
  await sql`truncate groups, player_accounts, guest_accounts, competitors cascade`;
  await repository.insertGroup({ id: "life-a", name: "Life A", createdAt: now });
  await repository.insertGroup({ id: "life-b", name: "Life B", createdAt: now });
});
afterAll(async () => {
  expect(await competitorMismatches(sql, { includeUnused: true })).toEqual([]);
  await sql.end();
});

it("removing an unplayed guest deletes its profile and competitor", async () => {
  await repository.createPlayer(guest("life-guest", "life-a"), startAt1000);
  const competitor = await competitorOf("players", "life-guest");
  expect(competitor).toBe(await competitorOf("guest_accounts", "guest_life-guest"));

  expect(await repository.removePlayerFromGroup("life-guest", "life-a")).toBe(true);
  expect(await competitorExists(competitor!)).toBe(false);
  expect(await competitorMismatches(sql, { includeUnused: true })).toEqual([]);
});

it("deleting a guest profile in use gives each of its rows its own competitor with the profile's rating", async () => {
  await repository.createPlayer(guest("life-shared", "life-a"), startAt1000);
  await repository.addGuestAccountToGroup("guest_life-shared", "life-b");
  const shared = await competitorOf("guest_accounts", "guest_life-shared");
  await sql`update competitors set rating = 1111, rated_games_played = 4 where id = ${shared!}`;

  await repository.deleteGuestAccount("guest_life-shared");
  const rows = await sql<{ id: string; competitor_id: string; rating: number; rated_games_played: number }[]>`
    select p.id, p.competitor_id, c.rating, c.rated_games_played
    from players p join competitors c on c.id = p.competitor_id order by p.group_id
  `;
  expect(rows).toHaveLength(2);
  expect(new Set(rows.map((row) => row.competitor_id)).size).toBe(2);
  expect(rows.every((row) => row.rating === 1111 && row.rated_games_played === 4)).toBe(true);
  expect(await competitorExists(shared!)).toBe(false);
  expect(await competitorMismatches(sql, { includeUnused: true })).toEqual([]);
});

it("deleting a group deletes the competitors of its rows with no owner and keeps guest profiles'", async () => {
  await insertRosterRows(sql, "life-a", [["life-ownerless", "Ownerless"]]);
  await repository.createPlayer(guest("life-kept", "life-a"), startAt1000);
  const kept = await competitorOf("guest_accounts", "guest_life-kept");

  await repository.deleteGroup("life-a");
  expect(await competitorExists("cmp_p_life-ownerless")).toBe(false);
  expect(await competitorExists(kept!)).toBe(true);
  expect(await competitorMismatches(sql, { includeUnused: true })).toEqual([]);
});

it("linking a row with no owner to a guest profile drops the row's own competitor", async () => {
  await insertRosterRows(sql, "life-b", [["life-loose", "Loose"]]);
  await repository.createPlayer(guest("life-owner", "life-a"), startAt1000);

  await repository.updateRosterEntry("life-loose", { guestAccountId: "guest_life-owner" });
  expect(await competitorOf("players", "life-loose")).toBe(await competitorOf("guest_accounts", "guest_life-owner"));
  expect(await competitorExists("cmp_p_life-loose")).toBe(false);
  expect(await competitorMismatches(sql, { includeUnused: true })).toEqual([]);
});
