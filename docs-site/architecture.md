# System Architecture

Pickleball Matchmaker is organized as a six-tier modular monolith with strict downward dependency rules, a single composition root, and a dual-runtime persistence adapter that serves production traffic on **Netlify (Node.js 22)** + **Neon Postgres** while supporting branch previews on **Cloudflare Workers**.

--8<-- "system-map.html"

---

## Six-Tier Layer Walkthrough

### Tier 1 — Clients & Browser Runtime

- **Hydration-safe React 19 Client Components** mark readiness via `useSyncExternalStore` (`data-hydrated="true"`) so form submissions never trigger native browser reloads before React event handlers attach.
- **Adaptive polling & Service Worker**: Live sessions poll dedicated read-only Route Handlers with client-held fingerprints (`live-stamp` and `open-play-sync`) to skip full payload transfers on unchanged ticks, and back off after failures (<span class="arch-tag arch-tag--issue">#292</span>). The service worker (`public/sw.js`) caches hashed Next.js assets and app icons only; pages and data always come from the network. Court poll alerts register browser `PushSubscription` endpoints via the Web Push API.

### Tier 2 — Next.js 16 App Router Boundary

- **Server Components (RSC)** handle all initial page reads directly against repositories, deduplicating per-render lookups (`getActivePlayerAccountId`, `getCachedPlayerAccount`) via React `cache()`.
- **Server Actions (`src/app/actions/`)** own every browser-triggered write (`15` `"use server"` modules + `6` server-side boundary helpers). Every action parses input via Zod v4 and wraps execution in `runAction` / `guardAction` (`src/app/actions/action-result.ts`).
- **Route Handlers (`src/app/api/`, `src/app/auth/google/complete/route.ts` & `src/app/.well-known/`)** handle browser-initiated reads that must bypass Next.js's sequential Server Action queue, Neon Auth OAuth proxying and callbacks, and the MCP connector that AI apps call (<span class="arch-tag arch-tag--issue">#318</span>).
- **Targeted Proxy (`src/proxy.ts`)**: Runs only on `matcher: ["/auth/google/complete"]`. It swaps Google's one-time verifier for a new Neon session and hands the identity to the return page in a signed `google_return` cookie (<span class="arch-tag arch-tag--issue">#320</span>), adding no latency to other routes.
- **Next.js runtime config (`next.config.ts`)**: Keeps `postgres` and `web-push` in `serverExternalPackages`, turns off the powered-by header, sends security headers with every response (no framing, `nosniff`, a referrer policy that hides guest share links; <span class="arch-tag arch-tag--issue">#313</span>), sets `experimental.staleTimes` (`dynamic: 30`, `static: 180`), and preserves the `/.netlify/identity/:path*` rewrite.

### Tier 3 — Auth, Session & Policy Layer

- **Stateless HS256 JWT cookies** (`jose`) carry `player_session` (30-day TTL + `sessionVersion` revocation check), `guest_session` (24-hour per-group device map), and `pending_google_signup` (30-minute signed OAuth handoff). `google_return` (2 minutes) proves the browser just came back from Google.
- **Centralized RBAC (`src/lib/auth/group-access.ts`)** evaluates every group permission through `can(access, action, context)` over a lazy-memoized `GroupAccess` object.
- **Database-backed throttling** (`auth_rate_limits` via `check_auth_rate_limit`) limits failed sign-ins, and also sign-ups, reset requests, verification emails and code entry (<span class="arch-tag arch-tag--issue">#310</span>), across stateless serverless invocations.
- **Privacy & Error Boundaries** clamp 5-portion profile visibility (`src/lib/privacy/profile-visibility.ts`) and scrub infrastructure errors (`src/lib/errors/public-error.ts`).

### Tier 4 — Composition Root & Domain Layer

- **Composition Root (`src/lib/server/dependencies.ts`)** <span class="arch-tag arch-tag--issue">#232</span> is the single module that chooses concrete implementations for repositories, login throttling, Web Push transport, MCP connections, password hashing, clocks, IDs, and RNG seeds.
- **Domain Services & Pure Aggregates (`src/lib/domain/`)** enforce business invariants inside repository transactions: `SessionService`, `OpenPlayService` + `OpenPlaySession` + `openPlayStore`, `SessionAdminService`, `RosterService`, `GuestIdentityService`, `PartnerRequestService`, `TournamentService`, `TrainingService`, `PlayerAccountService`, `rating-replay`, and `synergy-replay`. Each asks for only the repository steps it uses (<span class="arch-tag arch-tag--issue">#290</span>).
- **Pure Computational Engines**: Matchmaking (`src/lib/matchmaking/`), Elo ratings (`src/lib/matchmaking/rating.ts`), partner chemistry (`src/lib/synergy/`), tournaments (`src/lib/tournament/`), and recaps (`src/lib/recap/`) have zero database or Next.js imports.

### Tier 5 — Persistence & Runtime Adaptation Layer

- **`PostgresRepositories` (`src/lib/db/postgres-repositories.ts`)** implements `DomainRepository` as a thin facade over 7 specialized `PostgresArea` repositories sharing a single `postgres.Sql` connection or active transaction/savepoint.
- **Dual-runtime pooling (`src/lib/db/server-database.ts`)** switches automatically between a module-global connection pool (`max: 10`) on Node.js (Netlify production, local dev, CI) and a React `cache()` request-scoped pool (`max: 2`, `idle_timeout: 1`) on Cloudflare Workers.
- **Contract-tested dual backends**: Critical domain behaviors (guest identity rules, open play store, versioned updates, identity repository) share executable contract suites under `tests/fixtures/` run against both in-memory repositories and live PostgreSQL.

### Tier 6 — Data & External Infrastructure

- **Neon Postgres** stores 46 live application tables (plus `_migrations`), enforcing row-level security, cross-group integrity triggers, advisory transaction locks, and an isolated least-privilege `pickleball_rating_maintenance` role.
- **External services**: Neon Auth (Google OAuth + transactional email OTP via `auth@mail.myneon.app`), Komoot Photon / OpenStreetMap (court location autocomplete), Open-Meteo (hourly weather forecasts), and Web Push endpoints via `web-push` VAPID signing.

---

## Enforced Layering Rule

The dependency direction is strictly **downward**: `src/app/` and `src/components/` depend on `src/lib/`, while `src/lib/` is statically prohibited from importing anything from `src/app/` or `src/components/`. ESLint enforces this invariant in CI and local checks:

```js title="eslint.config.mjs:8-20"
  {
    // Layering (#232): src/lib is the domain and infrastructure layer. It must not
    // depend on routes, server actions or UI, which all depend on it.
    files: ["src/lib/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-imports": ["error", {
        patterns: [{
          group: ["@/app/*", "@/components/*"],
          message: "src/lib must not import from src/app or src/components (#232). Move the code to the layer that uses it.",
        }],
      }],
    },
  },
```

**Why this exists & failure mode prevented:** Without a hard lint boundary, domain services and repositories inevitably start importing `cookies()`, `revalidatePath()`, or action helpers from `src/app/actions/`. That couples core business logic to the Next.js request lifecycle, breaks standalone maintenance CLI scripts (`scripts/maintenance/service.ts`), and prevents running fast unit/simulation tests without mocking Next.js internals.

---

## Client-Server Read/Write Split <span class="arch-tag arch-tag--issue">#235</span>

Next.js dispatches browser Server Action calls **sequentially in a single FIFO queue**. If a background polling loop or keystroke autocomplete were implemented as a Server Action, every pending poll or search request would head-of-line block user button clicks (such as saving a score or starting a round).

To eliminate head-of-line blocking while keeping mutations uniform, Pickleball Matchmaker enforces a strict boundary:

- **Every browser write** uses a `"use server"` Server Action in `src/app/actions/` returning `ActionResult<T>`.
- **Initial page reads** execute directly inside React Server Components.
- **Route Handlers (`route.ts`)** are reserved for browser-fetched reads that must run concurrently or out-of-band, OAuth/auth callbacks, and callers outside the browser:

| Route Handler | Method(s) | Why It Is a Route Handler (Not a Server Action) |
| :--- | :--- | :--- |
| `src/app/api/groups/[groupId]/sessions/[sessionId]/live-stamp/route.ts` | `GET` | Runs every few seconds per live viewer; must never queue behind or block score-save Server Actions. Sends the new session state when the caller's `?stamp=` is out of date (<span class="arch-tag arch-tag--issue">#233</span>). |
| `src/app/api/groups/[groupId]/sessions/[sessionId]/open-play-sync/route.ts` | `GET` | Multi-device open play polling with stamp short-circuit (`unchanged: true`); zero-write (`viewOpenPlaySession`). |
| `src/app/api/polls/places/route.ts` | `GET` | Fires on keystrokes while typing court locations (proxies Photon OSM with 5-minute in-memory LRU cache). |
| `src/app/api/polls/weather/route.ts` | `POST` | Batches up to 12 `(lat, lon, playAt)` forecast lookups in parallel (`POST` only to carry a JSON body list; read-only). |
| `src/app/api/push/preferences/route.ts` | `GET` | Browser status fetch for scoped notification preferences (writes live in `src/app/actions/push.ts`). |
| `src/app/api/push/subscriptions/route.ts` | `GET` | Browser status fetch returning active endpoints, VAPID public key, and preferences (writes live in `src/app/actions/push.ts`). |
| `src/app/api/session/status/route.ts` | `GET` | Client session validity check (`signedIn` boolean) that clears revoked/expired cookies via `Set-Cookie`. |
| `src/app/api/auth/[...path]/route.ts` | `GET`/`POST`/`PUT`/`DELETE`/`PATCH` | Allowlisted proxy to Neon Auth (`POST sign-in/social`, `GET get-session`, `POST sign-out` only; all other paths return `404`). |
| `src/app/auth/google/complete/route.ts` | `GET` | HTTP redirect landing page after Google OAuth; reads the signed `google_return` cookie and issues a `player_session` or `pending_google_signup` cookie. |
| `src/app/api/mcp/route.ts` | `POST` | The MCP connector (<span class="arch-tag arch-tag--issue">#318</span>): AI apps call it with a bearer token, so it is the one route handler that writes. Answers `404` unless `MCP_CONNECTOR_ENABLED` is `true`. |
| `src/app/.well-known/oauth-protected-resource/[[...path]]/route.ts` | `GET` | Tells AI apps where to sign players in (RFC 9728). |

!!! note "Legacy Server Action Sync Helper"
    `syncOpenPlaySessionAction` in `src/app/actions/open-play.ts:336-371` still exists alongside the `GET .../open-play-sync` route handler. Like the route handler, it is strictly read-only and applies `viewOpenPlaySession` without writing to Postgres.

---

## Request Flows

### Server Action Write Path

--8<-- "save-a-score.html"

### Dual-Runtime Deployment & Request Flow

--8<-- "runtimes.html"

---

## Design Patterns Reference

Every recurring architectural pattern in Pickleball Matchmaker maps to a canonical file and prevents a specific class of production bugs:

| Pattern | Issue | Canonical Module(s) | Problem Solved / Failure Mode Prevented |
| :--- | :--- | :--- | :--- |
| **Composition Root** | `#232` | `src/lib/server/dependencies.ts`, `src/app/actions/action-context.ts`, `src/lib/polls/context.ts` | Eliminates scattered module-level test setters; guarantees tests swap repositories, throttles, clocks, and push transports coherently in one place. |
| **Uniform Action Boundary** | `#227` `#221` `#289` | `src/app/actions/action-result.ts`, `src/lib/errors/app-error.ts`, `src/lib/errors/public-error.ts` | Prevents unhandled exceptions from leaking SQLSTATEs, table names, or hostnames to browsers while preserving exact Zod field-error contracts. |
| **Lazy-Memoized Policy** | `#226` | `src/lib/auth/group-access.ts`, `src/app/actions/group-access.ts` | Consolidates all RBAC rules in `can()` while short-circuiting and caching each DB fact (`group`, `isOrganizer`, `roster`, `guestPlayerId`) on demand. |
| **Area-Sliced Facade + Savepoint Nested TX** | `#224` `#228` | `src/lib/db/postgres-repositories.ts`, `src/lib/db/postgres-area.ts` | Splits a large repository into 7 focused areas without breaking single-transaction atomicity; nested `transaction()` calls use Postgres `SAVEPOINT`s to avoid self-deadlocks and invisible uncommitted writes. |
| **Pure Aggregate + Transactional Store** | `#225` `#230` | `src/lib/domain/open-play.ts`, `src/lib/domain/open-play-store.ts`, `src/lib/domain/open-play-service.ts` | Separates pure domain state transitions (check-ins, backdate anchoring, inactivity timeout) from SQL persistence, policy checks, and rating replays. |
| **Competitor Identity** | `#229` | `src/lib/domain/competitor.ts`, `src/lib/db/postgres-competitors.ts` | Single source of truth for ratings (`competitors` table) shared across all roster rows owned by an account or guest profile; eliminates sync drift across denormalized copies. |
| **Optimistic Concurrency + Pessimistic Advisory Locks** | `#228` `#225` | `src/lib/db/postgres-play-repository.ts`, `src/lib/db/postgres-rating-repository.ts`, `src/lib/db/repository-conflict-error.ts` | Combines `WHERE id = $1 AND version = $2` (`RepositoryConflictError`, HTTP 409) for stale client updates with `pg_advisory_xact_lock` for serialized session starts, partner requests, and rating replays. |
| **Dual-Runtime DB Pooling** | — | `src/lib/db/server-database.ts` | Reuses a warm `max: 10` pool on Netlify Node.js while isolating request-scoped `max: 2` pools via `React.cache()` on Cloudflare Workers to prevent cross-request I/O crashes. |
| **Contract-Tested Dual Repositories** | `#224` `#228` `#230` | `tests/fixtures/guest-rules-contract.ts`, `tests/fixtures/open-play-store-contract.ts`, `tests/fixtures/versioned-update-contract.ts` | Runs identical behavioral specs against both in-memory fakes (fast unit tests) and live Postgres (integration tests) so mocks never silently diverge from SQL semantics. |

---

## Verbatim Core Pattern Excerpts

### Composition Root (`#232`)

`src/lib/server/dependencies.ts` is the sole place where production adapters are wired. Swapping `repository` in `setTestDependencies` automatically pairs it with an `InMemoryLoginThrottle` so unit tests never touch Postgres:

```ts title="src/lib/server/dependencies.ts:23-80"
export interface ServerDependencies {
  /** The domain repository: Postgres in production. */
  readonly repository: () => DomainRepository;
  /** Where failed player sign-ins are counted (#220). */
  readonly loginThrottle: () => LoginThrottle;
  readonly pollRepository: () => CourtPollRepository;
  readonly pushTransport: () => PushTransport;
  /** Apps players connected through the MCP connector (#318). */
  readonly mcpConnections: () => McpConnectionRepository;
  /** Clock, ids and seeds for the domain services. */
  readonly session: SessionServiceDependencies;
  /** A random UUID; services outside sessions build their record ids from it (#288). */
  readonly uuid: () => string;
  /** How account passwords are hashed and checked (#288). */
  readonly passwords: PasswordHasher;
}

const production: ServerDependencies = {
  repository: () => new PostgresRepositories(getDatabase()),
  loginThrottle: () => new PostgresLoginThrottle(getDatabase()),
  pollRepository: () => new PostgresCourtPollRepository(getDatabase()),
  pushTransport: () => new WebPushTransport(),
  mcpConnections: () => new PostgresMcpConnectionRepository(getDatabase()),
  session: {
    now: () => new Date(),
    nextId: (kind) => `${kind}_${randomUUID().slice(0, 12)}`,
    nextSeed: () => Math.floor(Math.random() * 0xffff_ffff),
  },
  uuid: () => randomUUID(),
  passwords: bcryptPasswordHasher,
};

let current: ServerDependencies = production;

export function serverDependencies(): ServerDependencies {
  return current;
}

/**
 * Tests only: replace some dependencies until the next call, or restore production with
 * null. A test repository also gets its own in-memory sign-in throttle, so sign-in tests
 * never touch Postgres.
 */
export function setTestDependencies(overrides: Partial<Omit<ServerDependencies, "repository">> & {
  readonly repository?: DomainRepository;
} | null): void {
  if (!overrides) {
    current = production;
    return;
  }
  const { repository, ...rest } = overrides;
  const throttle = repository ? new InMemoryLoginThrottle() : null;
  current = {
    ...production,
    ...(repository ? { repository: () => repository, loginThrottle: () => throttle! } : {}),
    ...rest,
  };
}
```

**Why this design matters:** Previously, individual modules held independent test overrides, making it easy for one subsystem (such as login throttling or poll repositories) to accidentally hit Postgres during an in-memory test. Centralizing overrides here guarantees test isolation and makes every runtime dependency explicit.

### Uniform Action Boundary (`#227`)

Every Server Action delegates parsing and exception translation to `runAction` / `guardAction`:

```ts title="src/app/actions/action-result.ts:89-113"
export async function runAction<Schema extends z.ZodType, Result extends { ok: boolean }>(
  input: unknown,
  options: { readonly schema: Schema; readonly invalid: InvalidInput<z.output<Schema>> } & ActionErrorOptions,
  handler: (data: z.infer<Schema>) => Promise<Result>,
): Promise<Result | ActionFailure> {
  const parsed = options.schema.safeParse(input);
  if (!parsed.success) return invalidInputResult(parsed.error, options.invalid);
  const data = parsed.data;
  return guardAction(options, () => handler(data));
}

/**
 * runAction without a schema, for actions that check their own arguments: anything the
 * handler throws becomes a safe message (see ActionErrorOptions).
 */
export async function guardAction<Result extends { ok: boolean }>(
  options: ActionErrorOptions,
  handler: () => Promise<Result>,
): Promise<Result | ActionFailure> {
  try {
    return await handler();
  } catch (error) {
    return actionErrorResult(error, options);
  }
}
```

**Why this design matters:** Next.js Server Actions serialize thrown errors across the RSC wire (producing opaque production error digests or leaking raw error messages). Returning a discriminated union (`ActionResult<T>`) with centralized Zod formatting and `publicErrorMessage` sanitization guarantees predictable client handling and prevents accidental data leaks.
