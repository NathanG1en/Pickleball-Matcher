# One competitor identity per player (#229)

How to move ratings onto a single competitor row, in steps that are each safe to deploy.
This is the plan. The steps land as separate PRs, and nothing in the UI changes.

## Today

A person can show up in three tables:

| Table | One row per | Rating columns |
|---|---|---|
| `players` | person per group (the roster row) | `initial_rating`, `rating`, `rated_games_played` |
| `player_accounts` | signed-up person | the same three |
| `guest_accounts` | guest profile shared across groups | the same three |

Each roster row has exactly one owner. Either `players.account_id` or `players.guest_account_id` is set; `players_single_identity_check` stops both being set, and `createPlayer` gives every guest row a guest profile. The one gap: deleting a guest profile sets `guest_account_id` to null, which leaves a row with no owner.

**What is input and what is output.** `initial_rating` is the only input. `rating` and `rated_games_played` are whatever the last replay produced (`calculateRatingReplay` in `src/lib/domain/rating-replay.ts`). They are a cache, stored on every copy.

**How the copies stay in step.** Each write copies by hand:

- `replaceRatingState` updates the account or guest profile, then every roster row that points at it. This is done separately in all three repositories: Postgres, in-memory and SQLite.
- `updatePlayer` and `setGuestProfileStartingRating` write a new starting rating onto the profile and all its roster rows.
- `linkGuestPlayer` copies the account's starting rating onto the roster row it converts.
- The maintenance tool (`scripts/maintenance/service.ts`) writes `player_accounts` and `players` itself.

**Where the copies are read, and which copy wins:**

| Reader | Starting rating comes from | Rating comes from |
|---|---|---|
| `listPlayers` (replay input, roster, matchmaking) | guest profile, else **roster row**, even for accounts | account, else guest profile, else roster row |
| `listPlayerSessionHistory` | **account**, else roster row | match history |

For an account, the replay starts from the roster row's copy. When an account has rows in several groups, it uses the oldest row, because `listPlayers` orders by `created_at`. The copies are meant to be equal, so this only matters if they have drifted. Step 0 checks for that.

**The identity key.** Code finds "this person" with `accountId ?? guestAccountId ?? id`. That appears five times in `rating-replay.ts` and once each in the maintenance tool, two training pages, a training action and the guest rules contract.

## Target

```
competitors (id, initial_rating, rating, rated_games_played, created_at)
player_accounts.competitor_id ─┐
guest_accounts.competitor_id ──┼─► competitors.id   (each account and guest profile owns one)
players.competitor_id ─────────┘                    (a roster row points at its owner's)
```

- **Keys.** `competitors.id` is the primary key. Each `competitor_id` column is a foreign key to it, and the three tables keep their own primary keys, so links and match history don't change.
  - `player_accounts.competitor_id` and `guest_accounts.competitor_id` are **unique**: an account or guest profile owns exactly one competitor.
  - `players.competitor_id` is not unique: an owner's roster rows in different groups share its competitor.
  - **One owner per competitor.** A competitor belongs to an account or a guest profile, never both. Unique constraints can't check across two tables, so a trigger on both refuses a `competitor_id` the other table already uses.
  - The competitor gets its own id rather than reusing the owner's, so it can change hands later. For example, an account could take over a claimed guest profile's competitor along with its history.
- **The rating is stored once**, on `competitors`, so the copies go away.
- **`competitorId` is the identity key**, replacing `accountId ?? guestAccountId ?? id`.
- **Linking a guest to an account** points the roster row at the account's competitor. The guest profile's competitor is deleted with the profile when nothing else uses it.
- **Synergy stays keyed by account.** Guests are left out of chemistry on purpose (`synergy-and-privacy-system.md`), and that doesn't change.
- **Write and read models split.** `RosterEntry` is the stored roster row: group, owner, `competitorId`, `active`, `pinned`. `PlayerRecord` becomes the read model the screens already use: name, avatar and rating, joined in. `initialRatingEdited` stays on the roster row, because it is a per-group flag.

## Steps

The production rule: Netlify runs `npm run db:migrate` while the previous build still serves traffic. So every migration has to work with the build before it, and columns are dropped only after production serves code that no longer reads them. Check the production deploy's `commit_ref` before merging a contract step. #230 followed the same pattern.

### Step 0: check the data (read-only, before any code)

Run these against a **Neon branch of production**, never production itself:

```sql
-- Roster rows whose starting rating differs from their account's or guest profile's.
select count(*) from players p join player_accounts a on a.id = p.account_id where p.initial_rating <> a.initial_rating;
select count(*) from players p join guest_accounts g on g.id = p.guest_account_id where p.initial_rating <> g.initial_rating;
-- Ratings that drifted (should be 0 after any replay).
select count(*) from players p join player_accounts a on a.id = p.account_id
  where (p.rating, p.rated_games_played) is distinct from (a.rating, a.rated_games_played);
select count(*) from players p join guest_accounts g on g.id = p.guest_account_id
  where (p.rating, p.rated_games_played) is distinct from (g.rating, g.rated_games_played);
-- Roster rows with no owner.
select count(*) from players where account_id is null and guest_account_id is null;
```

**Done when** every count is 0, or each non-zero one has a decision recorded on #229. A drifted rating fixes itself at the next replay. A starting rating that differs needs a choice of which copy is right, because the replay currently uses the roster row's.

### Step 1: add competitors alongside the copies (expand, migration only)

- Create `competitors`. Add a nullable `competitor_id` to `player_accounts` and `guest_accounts` (unique) and to `players` (indexed), each a foreign key to `competitors`.
- **Backfill.**
  - One competitor per account and per guest profile, copying that row's three values. Ids are `cmp_a_`, `cmp_g_` or `cmp_p_` plus the account, guest profile or roster row id, so they are stable, traceable and can't collide.
  - Roster rows take their owner's competitor.
  - Ownerless rows (Step 0) get their own competitor from the roster row.
- **Triggers that keep it right for code that doesn't know about competitors:**
  - Before insert on `player_accounts` or `guest_accounts` with no `competitor_id`: create a competitor from the row's values.
  - Before insert or update of `account_id`/`guest_account_id` on `players`: take the owner's competitor.
  - After update of the rating columns on `player_accounts` or `guest_accounts`: copy them onto the competitor.
  - After update of `initial_rating` on an ownerless roster row: copy it onto that row's competitor.
  - On `player_accounts` and `guest_accounts`: refuse a `competitor_id` the other table already uses.
  - After an account or guest profile is deleted: delete its competitor if no roster row still uses it. A roster row left with no owner gets its own competitor from its own values, because today's replay treats it as a separate person.
- Grant `pickleball_rating_maintenance` select on `competitors` and update on its three rating columns.
- No app code changes. An integration test checks the copies against the competitors after the app's own writes, including link, claim, merge and replay.

**Rollback:** drop the triggers, columns and table. Nothing reads them.

### Step 2: read and write the competitor (switch)

- Every rating read joins `competitors`: `listPlayers`, roster entries, accounts, guest profiles, the session recap and the maintenance tool. `PlayerRecord`, `PlayerAccountRecord` and `GuestAccountRecord` carry `competitorId`.
- `competitorKey` (`src/lib/domain/competitor.ts`) is the one identity key. The replay and the maintenance report use it.
  - The training pages and the guest rules contract still use `accountId ?? id`, but only to list each signed-up player once. Switching them would merge a guest's rows across groups in those lists, which changes the UI.
- `replaceRatingState` resolves each roster row to its stored competitor in SQL, ignoring the account ids the caller sends. It writes `competitors` and the copies in one statement.
- Code now creates and points competitors itself, so tests on trigger-less table copies work. That covers new accounts and guest profiles, rows joining a group, and linking and claiming. A new owner whose usual id is taken gets a suffixed one (`freshCompetitorId`). The step 1 triggers stay as the previous build's safety net.
- Starting-rating edits write the competitor, then the copies. The maintenance tool reads and writes `competitors` and still updates the copies.
- Migration `202612230005`:
  - lets the maintenance role read `player_accounts.competitor_id`;
  - adds `competitors` and `guest_accounts` to the maintenance lock.
- **In-memory and SQLite:** the owner's record stands in for the competitor, with ids from `competitorKey`. The guest rules contract and the integration parity check (copies against competitors after every test) cover both.
- **Proof that ratings don't move** (done 2026-12-23 on a Neon branch of production: 172 roster rows, 498 rated games):
  - The old and new replay agree exactly on every rating, game count and snapshot.
  - The new replay matches production's stored snapshots to 6 decimals. Ratings match to within 2.3e-13; those last-digit differences come from the Node.js version, and the old code produces them too.

**Done when** the comparison shows no differences and every rating reader goes through the competitor.

**Rollback:** revert the code. The copies are still written, so the old build reads correct values.

### Step 3: stop writing the copies (contract, code)

- Merge only once step 2 is live on Netlify production. (Step 2 went live on 2026-12-23 with deploy `da329ec7`.)
- Code stops writing the copy columns; every rating is written to `competitors` only. `RosterEntryChanges` loses `initialRating`, `rating` and `ratedGamesPlayed`: a row that gains an owner takes the owner's competitor, and with it the rating.
- Migration `202612230006` drops the step 1 sync triggers and their functions. The step 2 build already sets `competitor_id` on every insert and reads only `competitors`, so it keeps working during this deploy. The single-owner trigger stays: it guards the data, not the copies.
- The code takes over the triggers' clean-up (`deleteUnusedCompetitors`, `src/lib/db/postgres-competitors.ts`):
  - removing an unplayed guest, folding a row into another, deleting a guest profile or a group, and giving an ownerless row an owner all delete the competitors nothing uses any more;
  - deleting a guest profile still in use gives each of its rows its own competitor, starting from the profile's values.
- `competitor_id` becomes not null on all three tables. The copy columns become nullable with no default, because new rows leave them empty.
- Tests that insert rows with raw SQL create competitors first (`tests/fixtures/competitors.ts`). The frozen session oracle predates competitors, so its shadow tables allow a missing `competitor_id` and it is compared on its copies.
- Splitting `RosterEntry` from `PlayerRecord` (see Target) moves to its own change after step 4, since it touches every caller and no data. See "After step 4".

### Step 4: drop the copy columns (contract, migration only)

- Merge only once step 3 is live on Netlify production, and its deploy's `commit_ref` shows that.
- Merged after step 3 went live on 2026-12-23 (deploy of `14d157b9`).
- Migration `202612230007` drops `rating`, `rated_games_played` and `initial_rating` from `players`, `player_accounts` and `guest_accounts`. Dropping a column also drops the maintenance role's grants on it.
- No app code reads or writes the columns since step 3, so the step 3 build keeps working while this migration runs.
- The frozen session oracle still writes the columns, so its shadow tables add them back. `persistedReplayState` reads them only for that oracle (`withCopies`).
- The rating-persistence benchmark and its old-writer fixture are removed: the writer they measured against no longer exists. `docs/benchmarks/2026-11-03-rating-persistence.md` keeps the old results.

### After step 4: split the roster row from the read model (types only)

- No migration and no data change.
- `RosterEntry` (`src/lib/domain/group-types.ts`) is the stored roster row: group, owner, `competitorId`, `active`, `pinned`, `initialRatingEdited`, name and gender. It has no rating. `getRosterEntry`, `findRosterEntry`, `listGuestProfileEntries` and `updateRosterEntry` return it.
- `PlayerRecord` is the read-only read model: the row with its competitor's `initialRating`, `rating` and `ratedGamesPlayed`, and its owner's username, avatar and visibility, joined in. `listPlayers` and the actions that hand a player to the screens return it. `GuestIdentityService` returns the roster row as `listPlayers` reads it.
- Writes carry no rating. `createPlayer(entry: NewRosterEntry, newCompetitor?)` takes the starting rating only for a row with no owner, which gets a new guest profile and competitor; a row with an owner takes its owner's competitor. `updatePlayer` takes `RosterEntryUpdate`, and the starting rating is set on the row's competitor with `setStartingRating`.

## Risks

- **Starting ratings that differ between copies.** Step 0 finds them before anything moves.
- **The previous build during each deploy.** Steps 1 and 2 keep the copies correct for it. Steps 3 and 4 wait for production, as #230 did.
- **The maintenance tool.** It runs as its own database role with column grants. Each step updates those grants in the same migration, and `npm run test:maintenance` runs on every step.
- **A guest profile shared across groups, linked in one group.** Today the other groups' rows keep the guest profile's rating. With competitors they keep the guest profile's competitor, which is the same thing.

## Scale

Production on 2026-12-22 had 172 roster rows, 16 accounts and 5 groups. Every backfill is a single statement over a few hundred rows.
