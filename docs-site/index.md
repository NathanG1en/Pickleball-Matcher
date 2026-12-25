# Pickleball Matchmaker — Technical Architecture

Pickleball Matchmaker is a full-stack Next.js 16 (App Router) and PostgreSQL system for running recurring pickleball groups: fair round-robin court generation, live multi-device scoring, deterministic Elo rating and partner-chemistry replay, open play sessions, court scheduling polls with Web Push notifications, tournaments, drills, annual recaps, and an optional MCP connector that lets a player's AI app run sessions for them.

This documentation is an engineering reference grounded directly in the live codebase. Every pattern, invariant, SQL table, and code excerpt maps to concrete files and line ranges in the repository.

<div class="arch-links-row" markdown>
<span class="arch-tag arch-tag--prod">Production: Netlify Node.js + Neon Postgres</span>
<span class="arch-tag arch-tag--preview">Branch Previews: Cloudflare Workers (OpenNext)</span>
</div>

!!! warning "Deployment Topology Invariant"
    **Netlify** (`netlify.toml`, Node.js 22 serverless runtime) backed by **Neon Postgres** is the sole production runtime. **Cloudflare Workers** (`wrangler.jsonc`, `.github/workflows/deploy-cloudflare.yml`) is used exclusively for development and branch previews. Production connection-pooling, runtime latency, and serverless lifecycle decisions target Netlify + Neon.

---

## System Scale & Runtime Snapshot

All counts and dependency constraints below are verified against `package.json`, `migrations/`, and `src/`.

| Dimension | Verified Value | Source |
| :--- | :--- | :--- |
| Framework & UI | Next.js `^16.5.3`, React `^19.3.0`, Tailwind CSS `^4.3.3` | `package.json` |
| Language & Validation | TypeScript `^5.9.3`, Zod `^4.6.7` | `package.json` |
| Runtime Engine | Node.js `>=22.12.0` (`NODE_VERSION = "22"` on Netlify) | `package.json`, `netlify.toml` |
| Database Driver | `postgres` (`postgres.js`) `^3.4.8` (protocol-level prepared statements) | `package.json`, `src/lib/db/server-database.ts` |
| Authentication Primitives | `jose` `^6.2.12` (HS256 JWT cookies), `bcryptjs` `^3.0.3` (cost 12), `@neon/auth` `^0.8.2` | `package.json`, `src/lib/auth/` |
| SQL Migrations | **62** ordered SQL files (`202610060001` – `202612250001`) | `migrations/` |
| SQL Tables | **46** live application tables in `public` (+ `_migrations` metadata table = 47 total) | `migrations/`, `scripts/migrate.js` |
| Persistence Areas | **7** domain areas inside `PostgresRepositories` (+ `PostgresCourtPollRepository` and `PostgresMcpConnectionRepository`) | `src/lib/db/postgres-repositories.ts`, `src/lib/polls/postgres-court-poll-repository.ts`, `src/lib/mcp/postgres-connection-repository.ts` |
| Server Action Modules | **21** files under `src/app/actions/` (**15** `"use server"` modules + **6** server-side boundary helpers) | `src/app/actions/` |
| Route Handlers | **11** total (`route.ts`): **9** under `src/app/api/`, the Google return handler (`src/app/auth/google/complete/route.ts`) and the MCP connector's sign-in metadata (`src/app/.well-known/oauth-protected-resource/[[...path]]/route.ts`) | `src/app/` |
| Next.js Proxy | **1** targeted proxy (`src/proxy.ts`), `matcher: ["/auth/google/complete"]` | `src/proxy.ts` |
| Test Tooling | Vitest `^4.1.12`, `fast-check` `^4.10.2`, Playwright `^1.63.0`, `@axe-core/playwright` `^4.13.0` | `package.json` |

---

## Core Architectural Invariants

The backend has been refactored into a strict set of design invariants tracked by GitHub architecture issues. Violating any of these is treated as a regression:

1. **Single Composition Root** <span class="arch-tag arch-tag--issue">#232</span> — Every server dependency (`DomainRepository`, `LoginThrottle`, `CourtPollRepository`, `PushTransport`, `McpConnectionRepository`, `PasswordHasher`, and the clock/ID/seed generators) is instantiated in `src/lib/server/dependencies.ts` and accessed via thin accessors in `src/app/actions/action-context.ts` and `src/lib/polls/context.ts`. Tests swap dependencies exclusively via `setTestDependencies(...)`. ESLint forbids `src/lib/**` from importing `@/app/*` or `@/components/*`.
2. **Client-Server Read/Write Split** <span class="arch-tag arch-tag--issue">#235</span> — Every browser-initiated write is a Server Action under `src/app/actions/` returning `ActionResult<T>`. Reads are served by Server Components; Route Handlers under `src/app/api/` exist only for browser-fetched reads that must run outside Next.js's sequential Server Action queue (live-session polling, autocomplete, parallel weather lookups, push status, session status), auth callbacks, and external callers. The one route that writes is `/api/mcp`, because AI apps outside the browser call it; it goes through the same policy and domain services.
3. **Uniform Action Boundary & Error Sanitization** <span class="arch-tag arch-tag--issue">#221</span> <span class="arch-tag arch-tag--issue">#227</span> — Server Actions wrap execution in `runAction` or `guardAction` (`src/app/actions/action-result.ts`). Application errors (`AppError` subclasses) surface player-safe messages; database, driver, and OS errors are logged on the server and replaced with a caller-provided fallback.
4. **Centralized Lazy-Memoized Group RBAC** <span class="arch-tag arch-tag--issue">#226</span> — Every group authorization decision routes through `can(access, action, context)` in `src/lib/auth/group-access.ts`. `GroupAccess` memoizes group, organizer, roster, and guest cookie lookups per request so authorization never duplicates SQL queries or drifts between pages, actions, and poll endpoints.
5. **Competitor Identity Ownership** <span class="arch-tag arch-tag--issue">#229</span> — Ratings live **only** on the `competitors` table (`migrations/202612230007_drop_rating_copies.sql` dropped all rating columns from `players`, `player_accounts`, and `guest_accounts`). Every account and guest profile owns one competitor; all roster rows for that person share `competitor_id`. Application code (`src/lib/db/postgres-competitors.ts`), not database triggers, allocates competitors and cleans up unused ones.
6. **Area-Sliced Repository Facade & Savepoint Nested Transactions** <span class="arch-tag arch-tag--issue">#224</span> <span class="arch-tag arch-tag--issue">#228</span> — `PostgresRepositories` delegates to 7 domain-sliced areas sharing one `postgres.Sql` handle. Calling `repository.transaction(...)` inside an active transaction opens a Postgres `SAVEPOINT` on the same connection rather than borrowing a second pool connection.
7. **Transactional Domain Services & Pure Aggregates** <span class="arch-tag arch-tag--issue">#225</span> <span class="arch-tag arch-tag--issue">#230</span> <span class="arch-tag arch-tag--issue">#231</span> — Open play rules live in the pure `OpenPlaySession` aggregate (`src/lib/domain/open-play.ts`), persisted via `openPlayStore`, and orchestrated transactionally by `OpenPlayService` (with games filed directly on `matches.session_id` and no rounds). Roster, session administration, tournament, training and account rules follow the same shape in their own services (<span class="arch-tag arch-tag--issue">#288</span> <span class="arch-tag arch-tag--issue">#299</span>). A refusal is a thrown `DomainError` (<span class="arch-tag arch-tag--issue">#289</span>), which rolls the transaction back. Guest linking/claiming/merging rules live in `GuestIdentityService` and are pinned by dual-backend contract tests (`tests/fixtures/guest-rules-contract.ts`).
8. **Zero-Write Polling & Lean Sync Projections** <span class="arch-tag arch-tag--issue">#231</span> <span class="arch-tag arch-tag--issue">#234</span> — Live sync endpoints (`live-stamp` and `open-play-sync`) never mutate the database; stale open play sessions are projected as closed on read (`viewOpenPlaySession`) and finalized lazily on the next write behind an advisory lock.

---

## Documentation Map

| Chapter | Scope |
| :--- | :--- |
| [System Architecture](architecture.md) | Request map, ESLint layering enforcement, read/write split, design patterns reference table, and Netlify vs. Cloudflare Workers runtime topologies. |
| [Data & Persistence](data-and-persistence.md) | Full 46-table SQL taxonomy, Competitor Identity & Session/Open Play ERDs, `PostgresRepositories` 7-area facade, savepoint nesting, dual-runtime pooling, optimistic concurrency, migration runner, and isolated maintenance role. |
| [Auth, RBAC & Privacy](auth-and-security.md) | Multi-identity cookies (`player_session`, `guest_session`, `pending_google_signup`), Neon Auth & Google OAuth proxy allowlist, DB-backed attempt limits, `session_version` revocation, `GroupAccess` / `can()` RBAC matrix, error sanitization, and 5-portion profile visibility clamping. |
| [Domain Services & Aggregates](domain-services.md) | Deep dive into `SessionService`, `OpenPlaySession` + `openPlayStore` + `OpenPlayService` (double-checked auto-close & backdate anchoring), `GuestIdentityService` (`foldPlayerInto`, shared-game invariant, contract tests), `PartnerRequestService`, and the roster, session administration, tournament, training and account services. |
| [Matchmaking, Ratings & Synergy](matchmaking-and-ratings.md) | Round-generation solver, Stay Together constraints, deterministic Elo rating replay, and expectation-adjusted partner chemistry engine. |
| [Client, Live Sync & UI System](client-and-ui.md) | SSR hydration guards, adaptive polling & live stamps, optimistic reducers, draft preservation, and neobrutalist token/component architecture. |
| [Feature Subsystems](feature-subsystems.md) | Court polls, place autocomplete & weather forecasts, Web Push delivery, tournaments, training plans/drills, Pickleball Recap, and the MCP connector. |
| [Developer Guide](developer-guide.md) | Local database setup, testing pyramid (unit, contract, integration, simulation, targeted E2E), UI audit workflow, and maintenance CLI operations. |

---

## 30-Second Request Walkthrough: Submitting an Open Play Game

Tracing a single button press (**Submit Game Score** on an active Open Play session) shows how all six layers cooperate without leaking abstractions or leaving partial state:

1. **Client (`"use client"`)** submits `{ groupId, sessionId, team1PlayerIds, team2PlayerIds, team1Score, team2Score }` to `submitOpenPlayGameAction` (`src/app/actions/open-play.ts:177-189`).
2. **Action Boundary (`runAction`)** validates the payload with `submitOpenPlayGameSchema` (Zod v4), rejecting negative scores, tied scores, or duplicate player IDs before touching the database. Any uncaught infrastructure error is sanitized via `publicErrorMessage`.
3. **Auth & Policy Context (`getGroupAccess`)** resolves the signed `player_session` cookie (verifying `sessionVersion` against `player_accounts`) and constructs a request-scoped `GroupAccess` handle (`src/app/actions/group-access.ts:18-32`).
4. **Transactional Domain Service (`OpenPlayService.submitGame`)** opens a single `PostgresRepositories.transaction(...)` (`src/lib/domain/open-play-service.ts:242-269`):
   - Acquires the global transaction-scoped advisory lock `lockSynergyState()` (`pg_advisory_xact_lock`).
   - Loads `OpenPlaySession` via `openPlayStore.load(sessionId)` (checking inactivity auto-close if needed).
   - Evaluates `can(access, "view_session")` (while active) or `can(access, "revise_completed_session", { endedAt, now })` (once completed).
   - Calls the pure aggregate method `openPlay.recordGame(...)` to enforce active check-in, assign the next `courtNumber`, determine `rated` (`2v2` only), and compute `completedAt` (real clock vs. backdated +1 min anchor).
   - Inserts directly into `matches` (`round_id = null`, `session_id = session.id`) and `match_players` via `store.insertGame(...)`.
   - Runs `replayRatingsAndSynergies(groupId, repository)` inside the same transaction, updating `competitors`, `match_players` snapshots, and diff-upserting `player_synergy`.
5. **Cache Revalidation & Live Sync**: On commit, `submitOpenPlayGameAction` calls `revalidatePath` for the group and session pages. Other connected phones polling `GET /api/groups/[groupId]/sessions/[sessionId]/open-play-sync?stamp=...` detect a stamp mismatch from the lean `listOpenPlaySyncGames` query and fetch the updated state without blocking any user mutations.
