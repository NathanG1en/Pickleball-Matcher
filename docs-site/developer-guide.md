# Developer Guide

<div class="arch-links-row">
  <span class="arch-tag arch-tag--prod">Production · Netlify + Neon</span>
  <span class="arch-tag arch-tag--preview">Preview · Cloudflare Workers</span>
  <span class="arch-tag arch-tag--issue">#224 Area Repositories</span>
  <span class="arch-tag arch-tag--issue">#226 GroupAccess Policy</span>
  <span class="arch-tag arch-tag--issue">#227 Action Boundary</span>
  <span class="arch-tag arch-tag--issue">#232 Composition Root</span>
</div>

This guide provides concrete, copy-pasteable engineering recipes for extending Pickleball Matchmaker while upholding its architectural invariants, alongside the complete verification matrix and common pitfalls checklist.

---

## 1. Step-by-Step Extension Recipes

### Recipe 1: Adding a Server Action (`src/app/actions/`)

Under the **Client-Server Convention (<span class="arch-tag arch-tag--issue">#235</span>)**, every browser mutation is a `"use server"` function in `src/app/actions/` wrapped in `runAction` (or `guardAction` when custom argument checks replace Zod) from `src/app/actions/action-result.ts:88-113`.

1. **Define a strict Zod input schema** (either in `src/lib/validation/<area>.ts` or co-located in the action file).
2. **Wrap the handler in `runAction`**, providing a safe `invalid` policy and an opaque `fallback` string so raw Postgres or Node errors never reach the browser (`publicErrorMessage` surfaces only `AppError` / `DomainError` subclasses).
3. **Resolve `GroupAccess`** via `getGroupAccess(data.groupId)` (`src/app/actions/group-access.ts:18-33`) and delegate validation + persistence to a transactional [Domain Service](domain-services.md) (`OpenPlayService`, `SessionService`, `RosterService`, `TrainingService`, ...). The service throws `DomainError` to refuse, and `runAction` shows its message.
4. **Revalidate affected App Router paths** (`revalidatePath`) only after the transaction commits.

```ts title="Example (renameCourt is made up), modeled on src/app/actions/open-play.ts:24-65"
"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { defaultDependencies, getActionRepository } from "@/app/actions/action-context";
import { runAction, whenUniqueViolation, type ActionResult } from "@/app/actions/action-result";
import { getGroupAccess } from "@/app/actions/group-access";
import { OpenPlayService } from "@/lib/domain/open-play-service";

const renameOpenPlayCourtSchema = z.object({
  groupId: z.string().min(1),
  sessionId: z.string().min(1),
  label: z.string().trim().min(1, "Court label is required.").max(60),
});

export async function renameOpenPlayCourtAction(
  input: unknown,
): Promise<ActionResult<{ sessionId: string }>> {
  return runAction(
    input,
    {
      schema: renameOpenPlayCourtSchema,
      invalid: { firstIssue: "Invalid court label.", fieldErrors: true },
      fallback: "Unable to update court label.",
      unauthorized: "Only group organizers can rename courts.",
      onError: whenUniqueViolation({ ok: false, error: "That court label is already in use." }),
    },
    async (data) => {
      const access = await getGroupAccess(data.groupId);
      const service = new OpenPlayService(getActionRepository(), defaultDependencies);
      await service.renameCourt(access, data); // throws DomainError to refuse

      revalidatePath(`/g/${data.groupId}`);
      revalidatePath(`/g/${data.groupId}/sessions/${data.sessionId}`);
      return { ok: true, data: { sessionId: data.sessionId } };
    },
  );
}
```

---

### Recipe 2: Adding a Group Authorization Rule (`src/lib/auth/group-access.ts`)

Never compare `group.ownerAccountId === accountId` or call `repository.isGroupOrganizer(...)` inline (<span class="arch-tag arch-tag--issue">#226</span>). Every group permission lives in `can(access, action, context)` (`src/lib/auth/group-access.ts:137-186`).

1. **Add the action literal** to `GroupAction` (or add a toggleable key to `GroupOrganizerPermissionKey` in `src/lib/domain/group-types.ts` and defaults in `parseGroupOrganizerPermissions` in `src/lib/auth/group-permissions.ts` if hosts can grant/revoke it per group).
2. **Implement the decision branch in `can(access, action, context)`**, querying `GroupAccess` facts lazily from cheapest to most expensive (`access.accountId` → `access.isOrganizer()` / `access.isHost()` → `access.permissions()` → `access.accountPlayer()` / `access.guestPlayer()`) so denied visitors skip unnecessary roster queries.
3. **Extend the matrix tests in `tests/auth/group-access.test.ts`**, which exhaustively verify `can(...)` across `14` actor archetypes (`ACTORS`), `groupExists` (`true`/`false`), `hostOnRoster` (`true`/`false`), and `4` `PERMISSION_SETS`:

```ts title="src/lib/auth/group-access.ts:116-124, 154-160"
export type GroupAction =
  | "organize"
  | "host"
  | "belong"
  | "view_session"
  | "start_open_play"
  | "revise_completed_session"
  | OrganizerPermission;
// ...
    case "view_session": {
      if (!access.accountId && !(await access.guestPlayerId())) return DENY;
      if (await access.isMember()) return ALLOW;
      return decide(await access.isOrganizer());
    }
```

---

### Recipe 3: Adding a Database Migration (`migrations/`)

Schema migrations are plain SQL files executed in lexicographical order by `scripts/migrate.js` under transaction-scoped advisory lock `MIGRATION_LOCK_KEY = 7249103821` and recorded in `_migrations`.

1. **Create a timestamped SQL file**: `migrations/YYYYMMDDNNNN_<concise_snake_case>.sql` (for example, `migrations/202612260001_session_location_notes.sql`).
2. **Check `pickleball_rating_maintenance` column grants**: The least-privilege maintenance role (`migrations/202610220001_rating_maintenance.sql:41`) holds **column-level** `SELECT` privileges on `player_accounts` (deliberately excluding `password_hash`). Whenever you add a column to `player_accounts`—or a new table joined by `listPlayers()` or `listReplayMatches()`—include a conditional grant block so `npm run maintenance:correct-rating` and `npm run test:maintenance` do not fail with Postgres `42501 permission denied`:

```sql title="Pattern from migrations/202612230005_competitor_reads.sql:5-9"
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'pickleball_rating_maintenance') then
    grant select (your_new_column) on player_accounts to pickleball_rating_maintenance;
  end if;
end
$$;
```

3. **Apply to local dev and test branches**:
   ```bash
   npm run db:migrate        # Applies pending migrations to DATABASE_URL_UNPOOLED || DATABASE_URL
   npm run db:migrate:test   # Applies pending migrations to TEST_DATABASE_URL
   ```

!!! warning "Never Add Rating Columns Outside `competitors` (#229)"
    Ratings (`initial_rating`, `rating`, `rated_games_played`) live **only** on `public.competitors`. Never re-introduce cached rating columns onto `players`, `player_accounts`, or `guest_accounts`.

---

### Recipe 4: Adding a Domain Service or Repository Method

Persistence is partitioned into seven focused area interfaces (<span class="arch-tag arch-tag--issue">#224</span>) and wired in a single composition root (`src/lib/server/dependencies.ts`, <span class="arch-tag arch-tag--issue">#232</span>). Note that ESLint strictly forbids `src/lib/**` from importing anything under `src/app/**` or `src/components/**`.

1. **Declare the method on its area interface** in `src/lib/domain/repositories.ts` (`IdentityRepository`, `GroupRepository`, `PlayRepository`, `RatingRepository`, `TournamentRepository`, `TrainingRepository`, or `RecapQueries`). `DomainRepository` inherits all seven automatically.
2. **Implement the Postgres query** on the matching `Postgres*Repository` class (e.g., `src/lib/db/postgres-play-repository.ts`, which extends `PostgresArea` for shared `this.query` and `this.inTransaction` access) and add a one-line delegate in `PostgresRepositories` (`src/lib/db/postgres-repositories.ts`):
   ```ts title="src/lib/db/postgres-repositories.ts"
   // Play area (#224): PostgresPlayRepository.
   getSession(...args: Parameters<PlayRepository["getSession"]>) { return this.play.getSession(...args); }
   ```
   !!! tip "Nested Transactions Use Savepoints Automatically (#228)"
       Calling `await repository.transaction(async (tx) => ...)` on a `PostgresRepositories` instance that is *already* inside an open transaction automatically opens a PostgreSQL `SAVEPOINT` on the same connection (`src/lib/db/postgres-repositories.ts:59-68`), preserving uncommitted visibility and advisory locks without deadlocking the connection pool.
3. **Implement matching behavior in the in-memory area class** (`src/test-support/in-memory/`) and delegate to it from `InMemoryRepositories` (`src/test-support/in-memory-repositories.ts`). If the rule involves guest linking, claiming, or duplicate merging, keep `tests/fixtures/guest-rules-contract.ts` green on both backends.
4. **Test via `setTestDependencies`** (`src/lib/server/dependencies.ts:65-80`)—never add a second module-level mock setter:
   ```ts
   import { afterEach, beforeEach, describe, expect, it } from "vitest";
   import { setTestDependencies } from "@/lib/server/dependencies";
   import { InMemoryRepositories } from "@/test-support/in-memory-repositories";

   describe("my domain workflow", () => {
     let repo: InMemoryRepositories;

     beforeEach(() => {
       repo = new InMemoryRepositories();
       setTestDependencies({ repository: repo });
     });

     afterEach(() => {
       setTestDependencies(null);
     });

     it("commits atomically", async () => {
       // Invoke service or server action directly...
       expect(repo.committedTransactions).toBe(1);
     });
   });
   ```

---

### Recipe 5: Adding a Reusable UI Primitive (`src/components/ui/`)

1. **Audit `DESIGN.md` Section 6 first** (`Button`, `BackButton`, `CloseButton`, `Modal`, `BottomSheet`, `ConfirmDialog`, `SegmentedTabs`, `CustomDropdown`, `Alert`, `Badge`, `Toast`, `EmptyState`, `FormField`, `SearchBar`, `OtpInput`, `RatingSlider`, `VisibilityToggle`, `ActivityCalendar`, `Skeleton`, `ClientDate`, `IntentPrefetchLink`, `icons.tsx`). Reuse or compose an existing primitive whenever possible.
2. **Author `src/components/ui/<primitive>.tsx`** obeying light-mode neobrutalist tokens ([Client, Live Sync & UI System](client-and-ui.md)):
   - Semantic colors (`bg-surface`, `bg-canvas`, `bg-accent`, `hover:bg-accent-hover`, `text-ink`, `border-black`), zero hardcoded hexes.
   - Secondary text `text-neutral-600` (`text-neutral-500` floor; never `text-neutral-400`).
   - Hard offset shadows (`shadow-[2px_2px_0px_0px_#000]` or `shadow-[4px_4px_0px_0px_#000]`) **only** on clickable controls, never on static wrapper `<div>`/`<section>` elements.
   - `44×44px` minimum touch target (`min-h-11` or `before:-inset-*` hit-area expansion), `max(16px, 1rem)` on text inputs, and explicit `transition-[...]` property lists.
3. **Export & Document**: Re-export universal primitives from `src/components/ui/index.ts`, document usage in `DESIGN.md`, and run `npm run audit:ui`.

---

## 2. Testing & Quality Matrix

!!! warning "Mandatory Rule: Update Tests Before Running Them"
    Never run tests against stale expectations. Whenever behavior, data models, routes, or UI copy change, **update all affected unit, integration, and E2E specs (and `docs/pages/*.md` user-flow docs) BEFORE executing test commands**. When changing any user-visible badge, button label, or heading, run a fast static search across `tests/e2e/` (`acceptance.spec.ts`, `corrections.spec.ts`, `permissions.spec.ts`, `resilience.spec.ts`, `test-helpers.ts`) to synchronize assertions immediately.

| Command | Config / Runner | Backing Store & Scope | Typical Runtime & When to Run |
| :--- | :--- | :--- | :--- |
| `npm run lint` | `eslint .` (ESLint 9 + Next 16 + React 19) | Static AST check (`src/lib` import boundaries, hooks, a11y). | `~3s` — Run on every code change. |
| `npm run audit:ui` | `scripts/ui-audit.mjs` (diff-scoped; `--all` for full tree) | Static check for hardcoded hexes, `<4.5:1` neutrals, static shadows, `10+` line duplicate JSX blocks, and long UI copy. | `<1s` — Run after any edit under `src/components/` or `src/app/`. |
| `npm run typecheck` | `tsc --noEmit` (TypeScript 5.9) | Full-repo strict type verification. | `~3s` — Run on every code change. |
| `npm test` | `vitest.config.ts` | Node environment (`InMemoryRepositories`, `server-only` stubbed via `src/test-support/server-only.ts`); excludes `e2e`, `integration`, `maintenance-postgres`, `simulations`, `rate-limit`. | `~4s` — Run on every iterative task. |
| `npm run test:simulation` | `vitest.simulation.config.ts` | Monte Carlo matchmaking fairness, sit-out rotation, Elo convergence, and synergy calibration (`tests/simulations/**`, `30s` timeout). | On changes to `src/lib/matchmaking/` or `src/lib/synergy/`. |
| `npm run test:integration` | `vitest.integration.config.ts` | Real Postgres (`TEST_DATABASE_URL`, `maxWorkers: 1`, `fileParallelism: false`), including `competitor-parity.setup.ts` and `tests/auth/rate-limit.test.ts`. | On changes to SQL queries, migrations, transactions, or guest/competitor repositories. |
| `npm run test:maintenance` | `scripts/test-maintenance.mjs` + `vitest.maintenance.config.ts` | Spawns an ephemeral database `rating_maintenance_test_<uuid>` on loopback `MAINTENANCE_TEST_ADMIN_URL` and drops it `WITH (FORCE)` on exit. | On changes to `scripts/maintenance/`, RLS policies, or `pickleball_rating_maintenance` grants. |
| `npx playwright test <file>:<line>`<br>`npm run test:e2e -- --workers=4` | `playwright.config.ts` | Full browser E2E (`Mobile Chrome` Pixel 5 + `Desktop Chrome`) against `next dev -p 3100` (`.next-test`) and `TEST_DATABASE_URL`. | **Targeted single test on-demand only** during iteration; never run the full suite routinely. |

### Playwright Pool Budget & Safety Guards (`playwright.config.ts`)

1. **Production Database Safety Aborts (`playwright.config.ts:8-24`)**: Playwright immediately aborts startup if `TEST_DATABASE_URL` is unset or if `TEST_DATABASE_URL === DATABASE_URL`, preventing E2E runs from ever mutating a production or primary development branch.
2. **Why `--workers=4` Is the Local Ceiling and `--fully-parallel` Is Forbidden**:
   In Node.js (`src/lib/db/server-database.ts:13-24`), `createDatabase` allocates a single shared `postgres.js` pool capped at **`max: 10` connections** on the local `next dev` server. Multi-user and multi-tab E2E specs (`resilience.spec.ts`, `permissions.spec.ts`) open `2+` concurrent browser contexts per worker; `--workers=4` maximizes spec-file parallelism without exhausting the 10-connection pool or starving `next dev` compilation. Keeping `fullyParallel: false` ensures tests *within* each spec file execute sequentially without intra-file race conditions. (In CI, `.github/workflows/ci.yml` shards the suite across `6` runners via `--shard=i/6` with `3` workers each against `next start`, finishing in ~3.5 minutes, <span class="arch-tag arch-tag--issue">#240</span>.)

### Dual-Repository Contract Pattern (`tests/fixtures/guest-rules-contract.ts`)

Complex domain invariants—such as folding guest match history into an existing group member, converting a guest across multiple groups when claiming a share link, and rejecting merges when two entries shared a match—are verified by a single shared contract function `guestRulesContract(repository: () => DomainRepository | Promise<DomainRepository>)` (`tests/fixtures/guest-rules-contract.ts:18-202`):

- **Fast Unit Suite**: Passes `() => new InMemoryRepositories()`, verifying `GuestIdentityService` and the in-memory fake in milliseconds during `npm test`.
- **Postgres Integration Suite**: Passes a clean `PostgresRepositories` factory against `TEST_DATABASE_URL` during `npm run test:integration`, asserting that normalized views of `players`, `competitors` ratings, `attendance`, `rounds`, `guest_accounts`, and `player_accounts` match `GUEST_RULES_EXPECTED` byte-for-byte across both implementations.

---

## 3. Common Architectural Pitfalls Checklist

Before finalizing any change, verify none of these regressions were introduced:

- [ ] **Production Runtime Target**: Base connection-pooling, caching, and latency decisions on **Netlify (Node.js serverless) + Neon Postgres** (<span class="arch-tag arch-tag--prod">Production</span>), never on Cloudflare Workers (<span class="arch-tag arch-tag--preview">Preview Only</span>).
- [ ] **Competitor-Only Ratings (<span class="arch-tag arch-tag--issue">#229</span>)**: Read and write ratings solely through `competitors` (`competitor_id`), and group person records exclusively via `competitorKey(player)` (`src/lib/domain/competitor.ts`), never `accountId ?? guestAccountId ?? id`.
- [ ] **Host Roster Auto-Enrollment**: Creating a group automatically adds the authenticated creator to `players` as the host roster entry. Account for `1 (host) + N (added)` in roster count assertions.
- [ ] **Single Group Policy Entry Point (<span class="arch-tag arch-tag--issue">#226</span>)**: Route all authorization checks through `can(access, action)` in `src/lib/auth/group-access.ts`, never ad-hoc `ownerAccountId` comparisons.
- [ ] **Transactional Open Play & Synergy Lock Ordering (<span class="arch-tag arch-tag--issue">#225</span> <span class="arch-tag arch-tag--issue">#230</span> <span class="arch-tag arch-tag--issue">#231</span>)**: Put every Open Play mutation inside a single `OpenPlayService` transaction via `openPlayStore`; never check session state outside the transaction that writes it; never write during `GET` polling (`viewOpenPlaySession`); and always call `await tx.lockSynergyState()` **before** modifying `matches` or `players` when `replayRatingsAndSynergies` runs at the end of the transaction.
- [ ] **Server Action vs. Route Handler Split (<span class="arch-tag arch-tag--issue">#235</span>)**: Keep all browser writes in `src/app/actions/` (`runAction` / `guardAction`); use `src/app/api/` Route Handlers only for concurrent reads while typing/polling external auth/OAuth callbacks, or callers outside the browser such as `/api/mcp`, so Next.js's sequential Server Action queue is never blocked.
- [ ] **Composition Root Discipline (<span class="arch-tag arch-tag--issue">#232</span>)**: Wire server dependencies exclusively in `src/lib/server/dependencies.ts` (`setTestDependencies` in tests), and never import `src/app` or `src/components` from `src/lib`.
- [ ] **Maintenance Role Column Grants**: Grant `SELECT (<new_col>) ON player_accounts TO pickleball_rating_maintenance` whenever adding columns read by `listPlayers()` or maintenance replay.
- [ ] **Neobrutalist UI Discipline**: Zero hardcoded hexes, zero `text-neutral-400` on light surfaces, zero offset dropshadows on non-clickable containers, at most **one** `primary` lime CTA per screen, single entry points per user action, and no redundant eyebrow badges above clear modal titles.
- [ ] **Synchronized Page Docs & Tests**: Update affected `docs/pages/*.md` files and unit/integration/E2E specs **before** running quality checks and commit them together with the behavior change.

---

## 4. Building & Serving This Documentation Site

This technical architecture site is built with **[Zensical](https://zensical.org/)** and configured in `zensical.toml` at the repository root (`docs_dir = "docs-site"`, `site_dir = "site"`, `extra_css = ["stylesheets/extra.css", "stylesheets/diagrams.css"]`). No global Python environment setup is required when using `uvx`:

```bash
# Start local live-reloading preview server (http://localhost:8000)
uvx zensical serve

# Run strict production build (fails on broken internal links or missing nav files)
uvx zensical build --strict
```

The site is hosted on GitHub Pages at [nathang1en.github.io/Pickleball-Matcher](https://nathang1en.github.io/Pickleball-Matcher/). `.github/workflows/docs.yml` runs the strict build on pull requests that change the docs, and publishes the site when those changes reach `main`.

### Authoring Conventions for `docs-site/`

- **Navigation & Internal Links**: Every Markdown file under `docs-site/` must be registered in `zensical.toml` `nav` (`index.md`, `architecture.md`, `data-and-persistence.md`, `auth-and-security.md`, `domain-services.md`, `matchmaking-and-ratings.md`, `client-and-ui.md`, `feature-subsystems.md`, `developer-guide.md`). Use relative `.md` links between chapters so `zensical build --strict` validates every cross-reference.
- **Diagrams & Equations**: Diagrams are HTML fragments in `docs-site/diagrams/`, styled by `docs-site/stylesheets/diagrams.css` and pulled into a page with a `pymdownx.snippets` include. Because `pymdownx.arithmatex` is intentionally disabled in `zensical.toml`, write mathematical formulas in clean fenced `text`/`ts` blocks or Unicode notation rather than `$...$` LaTeX delimiters.
- **Code Grounding**: Cite exact repo-relative paths and line ranges (`title="src/lib/..."`) and copy verbatim constants, types, and implementations directly from `src/`.
