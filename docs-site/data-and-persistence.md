# Data & Persistence

Pickleball Matchmaker stores all durable state in **Neon Postgres**, managed by **62** forward-only SQL migrations (`migrations/202610060001_initial_schema.sql` through `migrations/202612250001_mcp_connections.sql`) covering **46** live application tables (plus the `_migrations` ledger table created by `scripts/migrate.js`).

Every table has Row-Level Security (RLS) enabled and enforces relational invariants directly in SQL alongside transactional application guards.

---

## Complete SQL Table Taxonomy

All 46 live application tables in `public`, grouped by domain and verified across all 62 migration files:

=== "Identity & Auth (6)"

    | Table | Introduced In | Purpose & Notable Schema Evolution |
    | :--- | :--- | :--- |
    | `player_accounts` | `202610130001` *(recreated)* | Registered user accounts (`username`, `email`, `password_hash`, `visibility_settings`, `ui_preferences`, `session_version`, `competitor_id NOT NULL`). *(Originally created in `202610070004`, dropped in `202610070005`, permanently restored in `202610130001`; rating columns dropped in `202612230007`.)* |
    | `guest_accounts` | `202612180001` | Cross-group guest profiles (`name`, `gender`, `share_token`, `created_in_group_id`, `competitor_id NOT NULL`). Rating columns dropped in `202612230007`; every share link was reset in `202612240001`. |
    | `oauth_accounts` | `202611160002` | External OAuth identity bindings (`provider`, `provider_user_id`, `account_id`). |
    | `password_reset_tokens` | `202611160001` | Single-use SHA-256 hashed password recovery tokens with expiry. |
    | `email_verification_tokens` | `202611160001` | Single-use SHA-256 hashed email verification tokens with expiry. |
    | `auth_rate_limits` | `202612200002` | DB-backed attempt limits (sign-in, sign-up, resets, emailed codes) keyed by `(scope, subject_hash)` and updated atomically via `check_auth_rate_limit(...)`. |

=== "Groups & Competitors (4)"

    | Table | Introduced In | Purpose & Notable Schema Evolution |
    | :--- | :--- | :--- |
    | `groups` | `202610060001` | Recurring pickleball groups (`id`, `name`, `is_public`, `owner_account_id`, `organizer_permissions` JSONB). *(Dropped `public_share_id` in `202610080002`, dropped `organizer_pin_hash` in `202612220001`, dropped global unique name index in `202612220002`.)* |
    | `group_organizers` | `202610100001` | Co-organizer appointments per `(group_id, account_id)`. |
    | `competitors` | `202612230004` | **Single source of truth for ratings** (`id`, `initial_rating`, `rating`, `rated_games_played`). Enforced single-owner across `player_accounts` and `guest_accounts` via trigger `enforce_competitor_single_owner()`. |
    | `players` | `202610060001` | Group-scoped roster entries (`group_id`, `name`, `gender`, `active`, `pinned`, `account_id`, `guest_account_id`, `initial_rating_edited`, `competitor_id NOT NULL`). Rating columns dropped in `202612230007`. |

=== "Sessions, Rounds & Matches (7)"

    | Table | Introduced In | Purpose & Notable Schema Evolution |
    | :--- | :--- | :--- |
    | `sessions` | `202610060001` | Structured (`type = 'regular'`) and open play (`type = 'open_play'`) sessions (`court_count`, `court_player_counts`, `stay_together_pairs`, `status`, `current_round_number`, `started_at`, `ended_at`, `recorded_at`, `version`). |
    | `session_attendance` | `202610060001` | Per-session player attendance (`joined_round`, `left_round`, `joined_at`, `left_at`). Enforces same-group membership (`enforce_session_player_group`) and auto-closes on player deactivation (`202612200003`). |
    | `rounds` | `202610060001` | Structured-session rounds (`round_number`, `status`, `seed`, `score_breakdown` JSONB, `version`). Open play rounds were permanently removed in `202612230003`. |
    | `matches` | `202610060001` | Individual games (`round_id` nullable for open play, `session_id`, `court_number`, `status`, `team1_score`, `team2_score`, `completed_at`, `rated`, `version`). Constraint `matches_round_or_session` requires at least one parent. |
    | `match_players` | `202610060001` | Match lineups (`match_id`, `player_id`, `team` `1|2`, `rating_before`, `rating_after` replay snapshots). |
    | `round_sits` | `202610060001` | Explicit sit-out tracking per `(round_id, player_id)` for fair rotation scoring. |
    | `session_partner_requests` | `202610260002` | Player-submitted Stay Together requests (`requester_player_id`, `partner_player_id`, `status`, `version`). |

=== "Ratings, Synergy & Tournaments (2)"

    | Table | Introduced In | Purpose & Notable Schema Evolution |
    | :--- | :--- | :--- |
    | `player_synergy` | `202610100003` | Canonical pair chemistry keyed by `(account_id_1, account_id_2)` (`matches_played`, `wins`, `synergy_score`, `weight_sum`, `contribution_sum`, `weight_sq_sum`). Extended with expectation-based fields in `202610220002`. |
    | `tournaments` | `202610100004` | Group brackets and team tournaments (`202610240001`) storing tournament format, status, and bracket state JSONB. |

=== "Polls & Web Push (13)"

    | Table | Introduced In | Purpose |
    | :--- | :--- | :--- |
    | `court_polls` | `202612050001` | Group court-scheduling polls (extended with open signup in `202612190001` and location metadata in `202612190002`). |
    | `court_poll_options` | `202612050001` | Candidate time/location slots on a court poll. |
    | `court_poll_audience` | `202612050001` | Targeted invitees for scoped court polls. |
    | `court_poll_responses` | `202612050001` | Player availability responses per poll. |
    | `court_poll_response_options` | `202612050001` | Per-option availability selections for each response. |
    | `court_poll_time_suggestions` | `202612190003` | Member-proposed alternative play times on a poll. |
    | `court_poll_time_votes` | `202612190003` | Votes cast on member time suggestions. |
    | `push_subscriptions` | `202612050001` | Devices that get alerts, per account: browsers (`endpoint`, `p256dh`, `auth`) and, since `202701020001`, the mobile app's Expo tokens (`transport = 'expo'`). |
    | `poll_notification_events` | `202612050001` | Idempotent notification event records for poll lifecycle changes. |
    | `poll_notification_deliveries` | `202612050001` | Per-subscription delivery audit log for Web Push fan-out. |
    | `poll_notification_preferences` | `202612190004` | Account-level global default notification settings. |
    | `group_poll_notification_preferences` | `202612190005` | Per-group notification preference overrides. |
    | `poll_instance_notification_preferences` | `202612190005` | Per-poll mute/override notification settings. |

=== "Training & Drills (7)"

    | Table | Introduced In | Purpose |
    | :--- | :--- | :--- |
    | `challenge_templates` | `202611220001` | Global and group-scoped drill library (extended with strategy drills in `202611220003`, synced in `202611300002`, skill levels in `202612150002`). |
    | `group_training_plans` | `202611220001` | Weekly training plans assigned to a group (`group_id`, `year`, `week_number`). |
    | `group_training_plan_items` | `202611220001` | Ordered drill challenges belonging to a group training plan. |
    | `personal_training_plans` | `202611220002` | Self-directed weekly training plans per account. |
    | `personal_training_plan_items` | `202611220002` | Ordered drill challenges belonging to a personal training plan. |
    | `training_results` | `202611220001` | Logged drill attempts (`score_primary`, `score_secondary`, `metric_value`, `notes`). |
    | `training_result_participants` | `202611220001` | Partner attribution and acceptance workflow for shared drill results (`202612030001`). |

=== "AI App Connections (2)"

    | Table | Introduced In | Purpose |
    | :--- | :--- | :--- |
    | `mcp_connections` | `202612250001` | AI apps a player approved (`account_id`, `auth_user_id`, `auth_session_id`, `client_id`, `client_name`, `redirect_host`, `session_version`, `disconnected_at`). |
    | `mcp_tool_calls` | `202612250001` | One row per connector call (`tool`, `outcome`, `created_at`) for the rate limit and a record of what an app did. No arguments, names or tokens. |

=== "Maintenance, Security & Idempotency (5)"

    | Table | Introduced In | Purpose |
    | :--- | :--- | :--- |
    | `rating_maintenance_target` | `202610220001` | Singleton host/port/database/environment binding preventing wrong-target maintenance runs. |
    | `rating_maintenance_operators` | `202610220001` | Maximum-2 slot allowlist (`slot IN (1, 2)`) of personal maintenance Postgres roles. |
    | `rating_correction_audit` | `202610220001` | Append-only audit log of starting-rating corrections and full replay reports. |
    | `idempotency_keys` | `202610060001` | Per-group idempotency cache (`(group_id, key)`, JSONB result). |
    | `organizer_login_attempts` | `202610060002` | Legacy organizer PIN throttle table *(retained in schema after `groups.organizer_pin_hash` was dropped in `202612220001`; active player auth uses `auth_rate_limits`)*. |

*(In addition, `scripts/migrate.js` creates `_migrations(name text primary key, applied_at timestamptz)` outside the SQL migration files.)*

---

## Core Entity-Relationship Diagrams

### Competitor Identity Model <span class="arch-tag arch-tag--issue">#229</span>

Ratings were historically duplicated across `players`, `player_accounts`, and `guest_accounts`. The four-step expand-and-contract migration (`202612230004` through `202612230007`) moved all rating state onto `competitors`, dropped the temporary sync triggers (`202612230006`), and dropped the duplicated rating columns (`202612230007`):

--8<-- "one-person-one-rating.html"

!!! info "Trigger vs. Application Responsibility (`#229`)"
    Only **one** competitor trigger remains in Postgres: `enforce_competitor_single_owner()` (preventing a `competitor_id` from being claimed by both a `player_accounts` row and a `guest_accounts` row). Creating competitors and deleting unused ones is performed explicitly in TypeScript (`src/lib/db/postgres-competitors.ts`).

### Structured Sessions vs. Open Play Direct Games <span class="arch-tag arch-tag--issue">#230</span>

Structured sessions (`sessions.type = 'regular'`) group matches under `rounds` with sit-out records (`round_sits`). Open Play sessions (`sessions.type = 'open_play'`) have **no rounds** (`migrations/202612230003_remove_open_play_rounds.sql`); their matches link directly to `sessions` via `matches.session_id` with `round_id = NULL`:

--8<-- "session-shapes.html"

---

## `PostgresRepositories`: 7-Area Facade & Savepoint Nested Transactions

`PostgresRepositories` implements the full `DomainRepository` interface (`src/lib/domain/repositories.ts`) by delegating to **7** focused area classes (`PostgresIdentityRepository`, `PostgresGroupRepository`, `PostgresPlayRepository`, `PostgresRatingRepository`, `PostgresTournamentRepository`, `PostgresTrainingRepository`, and `PostgresRecapQueries`), each extending `PostgresArea` (`src/lib/db/postgres-area.ts`) so every query automatically runs on the active transaction or savepoint handle.

```ts title="src/lib/db/postgres-repositories.ts:25-69"
export class PostgresRepositories implements DomainRepository {
  /** The pool, or the open transaction or savepoint; the areas run their queries on it. */
  readonly query: postgres.Sql;
  readonly inTransaction: boolean;
  private readonly identity: PostgresIdentityRepository;
  private readonly groups: PostgresGroupRepository;
  private readonly play: PostgresPlayRepository;
  private readonly ratings: PostgresRatingRepository;
  private readonly tournaments: PostgresTournamentRepository;
  private readonly training: PostgresTrainingRepository;
  private readonly recaps: PostgresRecapQueries;

  constructor(
    private readonly database: postgres.Sql,
    private readonly activeTransaction?: postgres.TransactionSql,
  ) {
    this.query = (activeTransaction ?? database) as unknown as postgres.Sql;
    this.inTransaction = Boolean(activeTransaction);
    this.identity = new PostgresIdentityRepository(this.query);
    this.groups = new PostgresGroupRepository(this);
    this.play = new PostgresPlayRepository(this);
    this.ratings = new PostgresRatingRepository(this);
    this.tournaments = new PostgresTournamentRepository(this);
    this.training = new PostgresTrainingRepository(this);
    this.recaps = new PostgresRecapQueries(this);
  }

  /**
   * Run `operation` atomically. Called on a repository that is already inside a
   * transaction, it opens a savepoint on the same connection (#228): the inner
   * work sees the outer transaction's uncommitted writes and keeps its locks,
   * and a failure rolls back only the inner work. Opening a second connection
   * here instead would hide those writes and could deadlock on a lock the outer
   * transaction already holds.
   */
  async transaction<T>(operation: (repository: DomainRepository) => Promise<T>): Promise<T> {
    if (this.activeTransaction) {
      return (await this.activeTransaction.savepoint((savepoint) =>
        operation(new PostgresRepositories(this.database, savepoint)),
      )) as unknown as T;
    }
    return (await this.database.begin((transaction) =>
      operation(new PostgresRepositories(this.database, transaction)),
    )) as unknown as T;
  }
```

**Why this design matters & failure mode prevented:** Services frequently compose transactional helpers (for example, `SessionService.startSession` calls `autoCloseOpenPlaySessionIfInactive`, which itself wraps work in `repository.transaction(...)`). If nested `transaction()` calls opened a fresh `database.begin(...)`, Postgres would check out a second connection from the pool: the inner transaction would not see uncommitted outer writes and would immediately **self-deadlock** on any advisory lock or row lock already held by the outer transaction. Using `activeTransaction.savepoint(...)` keeps the entire call tree on one pinned connection and isolates inner rollbacks cleanly.

---

## Dual-Runtime Connection Pooling

Netlify (Node.js 22) allows warm container instances to reuse TCP sockets across requests, whereas Cloudflare Workers forbids sharing I/O objects created in one request with another request (`"Cannot perform I/O on behalf of a different request"`). `src/lib/db/server-database.ts` detects the runtime and adapts pooling transparently:

```ts title="src/lib/db/server-database.ts:32-72"
function isCloudflareWorker(): boolean {
  return (
    typeof (globalThis as unknown as { WebSocketPair?: unknown }).WebSocketPair !== "undefined" ||
    (typeof navigator !== "undefined" && navigator.userAgent === "Cloudflare-Workers")
  );
}

// In Cloudflare Workers, TCP sockets cannot be shared across multiple requests.
// React's cache() memoizes the database client for the duration of the current
// request (Server Component or Server Action) and discards it when the request ends.
const getCloudflareWorkerDatabase = cache((connectionString: string): postgres.Sql => {
  return createDatabase(connectionString, {
    max: 2,
    idle_timeout: 1,
    connect_timeout: 15,
  });
});

export function getDatabase(): postgres.Sql {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) throw new Error("DATABASE_URL is required");

  // In Cloudflare Workers, use request-scoped database instances to prevent
  // "Cannot perform I/O on behalf of a different request" errors on button clicks and client navigation.
  if (isCloudflareWorker()) {
    return getCloudflareWorkerDatabase(connectionString);
  }

  // In Node.js (local dev, vitest, CI), use the shared global pool for maximum performance and connection reuse.
  if (globalThis.__appPostgresSql && globalThis.__appPostgresUrl !== connectionString) {
    void globalThis.__appPostgresSql.end({ timeout: 5 });
    globalThis.__appPostgresSql = undefined;
  }

  if (!globalThis.__appPostgresSql) {
    globalThis.__appPostgresSql = createDatabase(connectionString);
    globalThis.__appPostgresUrl = connectionString;
  }

  return globalThis.__appPostgresSql;
}
```

**Why this design matters:** In production on Netlify, `createDatabase` enables protocol-level prepared statements (`prepare: true`, supported by Neon's PgBouncer pooler) and maintains a `max: 10`, `idle_timeout: 20s` pool stored on `globalThis.__appPostgresSql`. On Cloudflare Workers branch previews, `React.cache()` binds a `max: 2`, `idle_timeout: 1s` client to the current request context so sockets are never reused across Worker isolate invocations.

---

## Competitor Allocation & Cleanup <span class="arch-tag arch-tag--issue">#229</span>

When a new player account or guest profile is created, or when an ownerless roster row is deleted, `src/lib/db/postgres-competitors.ts` handles competitor ID collision avoidance and orphan cleanup in application SQL:

```ts title="src/lib/db/postgres-competitors.ts:1-29"
import type postgres from "postgres";

/**
 * A competitor id for a new owner (#229): the usual `cmp_a_` / `cmp_g_` id, or that id with a
 * random suffix when it is already taken. A deleted owner's competitor can outlive it while
 * roster rows still use it, and a re-created owner must not share it. Same rule as the
 * step 1 triggers in migrations/202612230004_competitors.sql.
 */
export function freshCompetitorId(query: postgres.Sql, preferredId: string) {
  return query`(
    select case when exists (select 1 from competitors where id = ${preferredId})
      then ${preferredId} || '_' || replace(gen_random_uuid()::text, '-', '')
      else ${preferredId} end
  )`;
}

/**
 * Deletes the given competitors that nothing uses any more: no account, guest profile or
 * roster row points at them. Called after an owner or an ownerless roster row is deleted.
 */
export function deleteUnusedCompetitors(query: postgres.Sql, competitorIds: readonly string[]) {
  return query`
    delete from competitors c
    where c.id = any(${competitorIds as string[]}::text[])
      and not exists (select 1 from players p where p.competitor_id = c.id)
      and not exists (select 1 from player_accounts a where a.competitor_id = c.id)
      and not exists (select 1 from guest_accounts g where g.competitor_id = c.id)
  `;
}
```

**Why this design matters & failure mode prevented:** If an owner (e.g., a guest profile) is deleted while historical roster rows still reference its `competitor_id`, its competitor row survives. If a new record later reuses the same deterministic ID, `freshCompetitorId` appends a UUID suffix instead of silently merging two unrelated people's ratings. Conversely, `deleteUnusedCompetitors` prevents orphaned `competitors` rows from accumulating after guest merges, profile deletions, or group deletions.

In TypeScript domain code (such as `rating-replay.ts`), grouping roster rows by person always goes through `competitorKey(player)` (`src/lib/domain/competitor.ts:18-23`), never ad-hoc `accountId ?? guestAccountId ?? id` chains.

---

## Optimistic Concurrency & Pessimistic Advisory Locks

Pickleball Matchmaker combines two complementary concurrency controls:

1. **Optimistic Concurrency (`version` + `RepositoryConflictError`)** for client-facing edits to `sessions`, `rounds`, `matches`, and `session_partner_requests`. Every write passes `expectedVersion`; if another device modified the row first, `UPDATE ... WHERE id = $1 AND version = $2 RETURNING id` returns zero rows and throws `RepositoryConflictError` (HTTP `409`, `src/lib/db/repository-conflict-error.ts`).
2. **Batch Atomic Version Checking (`updateMatches`)** wraps multi-match score submissions in a single `unnest`-driven SQL statement inside a transaction so a conflict on *one* court rolls back *all* courts in the batch:

```ts title="src/lib/db/postgres-play-repository.ts:478-521"
  async updateMatch<M extends GameFields>(match: M, expectedVersion: number): Promise<M> {
    const version = expectedVersion + 1;
    const rows = await this.query<{ id: string }[]>`
      update matches set
        status = ${match.status}, team1_score = ${match.team1Score},
        team2_score = ${match.team2Score}, completed_at = ${match.completedAt},
        rated = ${match.rated ?? true},
        version = ${version}
      where id = ${match.id} and version = ${expectedVersion}
      returning id
    `;
    if (rows.length === 0) throw new RepositoryConflictError();
    return { ...match, version };
  }

  async updateMatches<M extends GameFields>(updates: readonly VersionedUpdate<M>[]): Promise<readonly M[]> {
    if (updates.length === 0) return [];
    if (new Set(updates.map(update => update.record.id)).size !== updates.length) throw new RepositoryConflictError();
    // A partial version conflict must roll back the rows that did match too.
    // Transactional callers must let the conflict escape their callback.
    if (!this.inTransaction) {
      return this.transaction(repository => repository.updateMatches(updates));
    }
    const matches = updates.map(update => ({ ...update.record, version: update.expectedVersion + 1 }));
    const rows = await this.query<{ id: string }[]>`
      update matches as m
      set status = v.status, team1_score = v.team1_score, team2_score = v.team2_score,
          completed_at = v.completed_at, version = v.version, rated = v.rated
      from unnest(
        ${matches.map(match => match.id)}::text[],
        ${matches.map(match => match.status)}::text[],
        ${matches.map(match => match.team1Score)}::int[],
        ${matches.map(match => match.team2Score)}::int[],
        ${matches.map(match => match.completedAt?.toISOString() ?? null)}::timestamptz[],
        ${matches.map(match => match.version)}::int[],
        ${this.query.array(matches.map(match => match.rated ?? true), 16)}::boolean[],
        ${updates.map(update => update.expectedVersion)}::int[]
      ) as v(id, status, team1_score, team2_score, completed_at, version, rated, expected_version)
      where m.id = v.id and m.version = v.expected_version
      returning m.id
    `;
    if (rows.length !== matches.length) throw new RepositoryConflictError();
    return matches;
  }
```

3. **Pessimistic Transaction-Scoped Advisory Locks (`pg_advisory_xact_lock`)** serialize cross-row invariants where row-level versions are insufficient:
   - `lockSynergyState()` (`hashtextextended('pickleball:synergy-state', 0)`) — serializes all rating/chemistry replays, score mutations, guest links, and open play auto-closes.
   - `lockGroupSessionStart(groupId)` (`hashtextextended('pickleball:session-start:' || groupId, 0)`) — prevents two concurrent session starts from both passing the "no active session" check.
   - `lockPartnerRequests(sessionId)` (`hashtextextended('pickleball:partner-requests:' || sessionId, 0)`) — serializes Stay Together partner request submissions, approvals, and attendance changes.
   - `lockPlayerAccount(id)` / `lockGuestAccount(id)` (`SELECT ... FOR UPDATE`) — locks identity rows (in sorted ID order when locking two guest profiles) to prevent deadlocks during concurrent links/claims.

---

## Migration Runner & Maintenance Role Isolation

### Migration Runner (`scripts/migrate.js`)

Production deploys on Netlify run `npm run db:migrate && npm run build` (`netlify.toml:8`). The runner (`scripts/migrate.js`):

- Prefers `DATABASE_URL_UNPOOLED` over `DATABASE_URL` (falling back to `TEST_DATABASE_URL` when invoked with `--test`), connecting with `{ prepare: false, max: 1 }`.
- Acquires a transaction-scoped advisory lock (`pg_advisory_xact_lock(7249103821)`) during both metadata bootstrap and **each individual migration file**, making concurrent deploys safe on both direct and PgBouncer-pooled URLs.
- Re-checks `_migrations` inside each file's locked transaction before calling `tx.unsafe(content)` so a second concurrent deploy skips already-applied files cleanly.

### Isolated Rating Maintenance Role (`pickleball_rating_maintenance`)

Starting-rating corrections (`scripts/maintenance/correct-rating.ts`) must never run as the Neon database owner. Instead, `migrations/202610220001_rating_maintenance.sql` and `scripts/maintenance/provision.sql` enforce defense-in-depth:

1. **Role separation**: `provision.sql` creates at most two named personal `NOLOGIN` roles (`slot IN (1, 2)` in `rating_maintenance_operators`), grants them `pickleball_rating_maintenance`, and pins the allowed environment/host/port/database in the singleton `rating_maintenance_target` table.
2. **CLI verification (`scripts/maintenance/service.ts:20-47`)**: Inside every transaction (`REPEATABLE READ READ ONLY` for dry-run previews; `READ WRITE` for `--apply`), `authorize()` confirms `session_user` is a registered operator with no superuser, `neon_superuser`, `pg_read_all_data`, `pg_write_all_data`, or database-owner membership, and `verifyTarget()` confirms the host/port/database match `rating_maintenance_target`.
3. **Narrow table lock (`lock_rating_maintenance_history()`)**: A `SECURITY DEFINER` function (`migrations/202612230005_competitor_reads.sql:14-26`) verifies operator membership and acquires `ACCESS EXCLUSIVE MODE NOWAIT` across all rating-replay tables (failing fast with SQLSTATE `55P03` if live scoring is active).
4. **Column-level `player_accounts` grants**: Because `pickleball_rating_maintenance` is granted explicit column-level `SELECT` privileges on `player_accounts` (rather than `SELECT *`, protecting `password_hash`), **any migration that adds a column to `player_accounts` read by shared queries like `listPlayers()` MUST explicitly grant `SELECT (<column>) ON player_accounts TO pickleball_rating_maintenance`** (see `migrations/202611140002_rating_maintenance_visibility_grants.sql`, `202611300001`, `202612100001`, and `202612230005`). Otherwise maintenance runs fail with PostgreSQL `42501` (`insufficient_privilege`).
