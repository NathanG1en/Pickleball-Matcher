<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# Project Instructions & Agent Guidelines

**Repo layout** (#351): this is a pnpm monorepo. Paths below that start with `src/`, `tests/` or `migrations/` are inside `apps/web/`. Run `pnpm` scripts from the repo root (`pnpm lint`, `pnpm typecheck`, `pnpm test`) wherever an entry says `npm run`, and run `npx playwright` from `apps/web/`. For the mobile app, read section 5 first.

## 1. Test Updates & End-to-End (E2E) Guidelines

### Page Documentation
- Maintain user-facing page and flow documentation in `docs/pages/`, organized by area (for example, `profile.md`, `groups.md`, and `sessions.md`). These docs describe the current UI and user-visible behavior, including important states, actions, navigation, and permissions.
- Before committing any change that affects a page, component, route, or user flow, update the documentation for every affected page in the same commit. If the relevant page documentation does not exist yet, create it as part of the change.
- Keep page docs aligned with the shipped behavior; do not use them as a change log. Link to existing feature or architecture docs when they provide deeper implementation context.

### Mandatory Test Updates Before Running Tests
**Every time a change is made, you MUST edit and update all necessary tests—including unit, integration, and E2E tests—BEFORE running them.**
- Never run tests against stale expectations or outdated assertions. Proactively update test files to reflect changes to behavior, UI elements, data models, or user flows before executing any test commands.
- **Fast Static Grep Protocol (DO NOT run the full E2E test suite):**
  - **Changed UI Text / Badges**: Whenever user-visible text changes (e.g. changing badge labels like "Public" → "Everyone", button text, status badges, or headers), you MUST run `grep_search` across `tests/e2e/` for the old string to find and update all assertions in specs (such as `permissions.spec.ts`, `acceptance.spec.ts`, and `resilience.spec.ts`). This is a fast, sub-second static inspection.
  - **Database Column Additions**: Whenever you add or query a new column on `player_accounts`, check `migrations/` to ensure the `pickleball_rating_maintenance` role is granted SELECT access if the column is read in shared repository queries like `listPlayers()`.
- For every page or user-flow change, review all affected specs under `tests/e2e/` and `tests/e2e/test-helpers.ts` using static search so test files remain synchronized in the same commit.

### E2E Test Guidelines
When making changes to:
- **Authentication & Authorization** (e.g. player signup, login, session cookies).
- **Group Creation & Onboarding** (e.g. `/setup`, group forms, visibility, redirect targets).
- **Group Dashboard & Navigation** (e.g. `/g/[groupId]`, header actions, roster links, back buttons).
- **Session & Matchmaking Workflows** (e.g. `/sessions/new`, court counts, attendance, round generation, scoring, attendance adjustments, round undo).
- **Accessibility & ARIA Attributes** (e.g. labels, roles, Axe audits).

**CRITICAL: Do NOT run the full Playwright suite (`npm run test:e2e`) during standard iterative tasks.**
- Verify changes using static inspection, `npm run typecheck`, `npm run lint`, and fast Vitest unit/component tests (`npm test`, ~4s).
- If you specifically need to verify an E2E test case, run ONLY that single targeted file or line (e.g. `npx playwright test tests/e2e/permissions.spec.ts:498`), never the whole suite.
- **Playwright Worker Parallelism**: When running multiple E2E tests or an on-demand suite, pass `--workers=4` (e.g. `npx playwright test --workers=4` or `npm run test:e2e -- --workers=4`) instead of the `playwright.config.ts` default (`1` locally). CI runs the suite as six shards (`--shard=i/6`) with 3 workers each, in about 3.5 minutes (see `.github/workflows/ci.yml`, #240). Do **not** exceed 4 workers and do **not** pass `--fully-parallel`:
  - `src/lib/db/server-database.ts` shares a single `max: 10` Postgres connection pool on the local `next dev` server, and multi-user/multi-tab specs open 2+ browser contexts per worker—4 workers maximizes spec-level parallelism without exhausting DB connections or overloading `next dev`.
  - Keeping `fullyParallel: false` ensures tests within each spec file run sequentially, preventing intra-file race conditions.

Key E2E specs for reference:
- `tests/e2e/acceptance.spec.ts` (PRD acceptance: group creation, roster setup, court generation, match scoring, round progression)
- `tests/e2e/corrections.spec.ts` (Match score edits, cancellations, round undos, mid-session attendance)
- `tests/e2e/permissions.spec.ts` (Private group access control, member permissions, role transfers)
- `tests/e2e/resilience.spec.ts` (Draft score preservation on validation errors, multi-tab sync, accessibility audits)
- `tests/e2e/test-helpers.ts` (Shared helpers such as `createAndSignInPlayer` and `createTestGroup`)

## 2. Key Architecture & Flow Reminders
- **Deployment Environments**: **Netlify** (`netlify.toml`, Node.js serverless runtime) is the production deployment; **Cloudflare Workers** (`wrangler.jsonc`, `.github/workflows/deploy-cloudflare.yml`) is used only for testing development/branch changes. Base production performance, runtime, and database-pooling recommendations on Netlify + Neon rather than Cloudflare Workers.
- **New Packages**: package versions must be at least 7 days old (`.npmrc`). CI and the Cloudflare workflows run `npm run check:packages` before installing. Don't add an exception or raise a version past the limit without the user's approval.
- **Player Accounts**: Group creation requires an authenticated player account. The creator is automatically added to the group roster as the host player. Account for the host player in expected player counts (e.g., host + 13 added players = 14 players on roster).
- **Client-Server Convention** (#235): every write from the browser is a server action in `src/app/actions/` that returns `ActionResult` and handles errors through `runAction` / `guardAction` (`action-result.ts`). Reads come from Server Components; add a route handler under `src/app/api/` only for a read the browser must fetch itself (`polls/places` autocomplete, `polls/weather`, `push/*` status, `session/status`, live-session sync; `polls/weather` is a POST only to send its list of lookups) or for auth and external callers. The mobile app reads and writes through `/api/v1` (section 5). The client dispatches server actions one at a time, so lookups that run while typing or in parallel stay route handlers.
- **Where Code Goes** (#288, #291): put each piece in the layer that owns it, and copy `TournamentService` with `src/app/actions/tournaments.ts` as the reference example.
  - *Server action*: parse with Zod → check access → call one service method → `revalidatePath`. Transport concerns (cookies, sign-in throttle) stay here too. Emailed codes, their limits and the Neon Auth calls behind them are in `AccountRecovery` (`src/lib/auth/account-recovery.ts`, #352), which `/api/v1/auth` shares.
  - *Domain service* (`src/lib/domain/*-service.ts`): every rule, lookup and write behind that action. Extend the service that owns the concept; start a new one for a new concept. `group-organizers.ts` still has rules inline: move a rule into a service when you change it.
  - *Page*: a loader file beside it reads the data (`load-group-dashboard-data.ts`), and pure functions in `src/lib/` shape it (`src/lib/groups/dashboard-view.ts`).
  - *Client component*: rendering. State and server calls go in a feature hook named for its job (`use-next-lineup.ts`), and calculations go in pure functions in `src/lib/`. Vitest has no DOM, so a pure function is how hook logic gets a unit test.
- **Split by Responsibility** (#290, #291): when a change adds a second job to a file, or takes it past about 600 lines, split it by concern in the same PR. Group a hook's inputs into a few named objects once it needs more than about 8. `recap-engine.ts`, `recap-pages.tsx` and `icons.tsx` are long on purpose.
- **Service Dependencies** (#290): a service's constructor takes the narrowest repository slice it uses, `Transactional<TournamentRepository & Pick<GroupRepository, "listPlayers">>`, plus an object with its clock and id source (`now`, `nextId`). Wire it with a `get…Service()` in `action-context.ts`, and unit test it in `tests/domain/` against `InMemoryRepositories` with a fixed clock and ids.
- **One Transaction per Change** (#225): a service method reads the state it decides on, checks it and writes inside a single `repository.transaction`, so two people acting at once can't both pass a check made on stale data.
- **Two Repository Implementations** (#224): a repository method exists in Postgres (`src/lib/db/`, `src/lib/polls/`) and, for domain repositories, in memory (`src/test-support/in-memory/`). Change both together, and cover behaviour they must share with a contract in `tests/fixtures/*-contract.ts` that runs against each.
- **Live Updates** (#233, #292): people watching a regular session poll a small stamp and apply the returned snapshot in place (`use-live-session-sync.ts`), with `router.refresh()` only when the session ends or no snapshot comes back. Open play uses the same in-place snapshot polling (`use-open-play-sync.ts`), and organizer sync is #286. Take every poll delay from `getSessionPollDelay`, passing the failures in a row so polling backs off.
- **Schema Changes** (#249, #251): Netlify migrates during the build while the previous release still serves traffic, so each migration must work with the code already in production. Remove or rename a column in two releases: first ship code that no longer uses it, then drop it once production runs that code.
- **Service Refusals** (#289): a domain service refuses an expected case (not found, not allowed, invalid input or state, conflict) by throwing `DomainError` with a code and the message the player sees; the helpers `notFound`, `notAllowed`, `invalid` and `conflict` in `src/lib/domain/errors.ts` do it in one call. Services return plain values, never `{ ok: false }` or `null` for a refusal. Throwing inside `repository.transaction` rolls the write back, and the action's `runAction` / `guardAction` shows the message unchanged (unless the action sets `hideErrorDetails`), so the action needs no check of its own. A refusal about one form field passes its name (`invalid(message, "email")`) and the action shows the message beside that field too; an action with `hideErrorDetails` still shows refusals by passing `onError: domainRefusal` (`action-result.ts`). Anything else thrown is unexpected: it rolls back too and the browser sees the action's `fallback`. The poll module throws `PollError` the same way (it carries the HTTP status for poll routes), and pure aggregates such as `OpenPlaySession` may return a decision that their service turns into a `DomainError`.
- **Group Authorization** (#226): who may do what in a group is decided in one place, `can(access, action)` in `src/lib/auth/group-access.ts`. Server code gets a `GroupAccess` from `getGroupAccess(groupId)` (`src/app/actions/group-access.ts`) or uses the guards built on it (`requireOrganizer`, `requireGroupPermission`, `requireGroupHost`, `canViewGroupSession`, `canReviseCompletedSession`). Add a rule there rather than comparing `ownerAccountId` or calling `isGroupOrganizer` inline, and extend the equivalence and matrix tests in `tests/auth/group-access.test.ts`.
- **Composition Root** (#232): every server dependency (domain and poll repositories, push transport, sign-in throttle, clock and ids) is chosen in `src/lib/server/dependencies.ts`. Code reaches them through `getActionRepository`, `defaultDependencies` (`action-context.ts`) and `getPollRepository` / `getPushTransport` (`lib/polls/context.ts`); tests swap them only with `setTestDependencies(...)` and reset with `setTestDependencies(null)`. Do not add another module-level setter. `src/lib` must not import `src/app` or `src/components` (ESLint enforces it).
- **Open Play Writes** (#225): every open play change is one method of `OpenPlayService` (`src/lib/domain/open-play-service.ts`), which also checks the group policy inside its transaction. Open play's own rules (who is present, how games are timed and numbered, ending, auto-close, moving the date) live on the `OpenPlaySession` aggregate (`src/lib/domain/open-play.ts`, #230); load and save it through `openPlayStore` (`open-play-store.ts`). Open play games belong to the session with no round (`matches.session_id`, read with `listSessionGames`).
- **Competitor Identity** (#229): a rating belongs to a competitor (`competitors` table). An account or guest profile owns one, and all its roster rows share it through `competitor_id`. Read ratings through the competitor and group rows by person with `competitorKey` (`src/lib/domain/competitor.ts`), never `accountId ?? guestAccountId ?? id`. Ratings live only on `competitors`; `players`, `player_accounts` and `guest_accounts` have no rating columns. Roster writes take `RosterEntry` (the stored row, no rating); `PlayerRecord` is the read-only read model with the competitor's rating joined in. Code, not triggers, creates competitors and deletes unused ones (`src/lib/db/postgres-competitors.ts`).
- **Guest Identity Rules** (#224): linking a guest to an account, claiming a guest profile, linking guest profiles and merging guest duplicates live in `GuestIdentityService` (`src/lib/domain/guest-identity-service.ts`). Repositories only provide plain steps (`getRosterEntry`, `foldPlayerInto`, `updateRosterEntry`, ...); put rule changes in the service, and keep `tests/fixtures/guest-rules-contract.ts` passing on Postgres and in memory.
- **MCP Connector** (#318): AI apps reach players' groups through `/api/mcp` (`src/lib/mcp/`, see `docs/mcp-connector.md`). A tool loads what it names through `ToolContext` (which applies `can()`), writes only through the domain services, and returns only fields listed in `src/lib/mcp/views.ts`. Never add a tool that deletes, undoes or changes roles, privacy or ratings, and never return another player's rating, gender, email, username or account id. Cover each new tool in `tests/mcp/tools.test.ts`, including the member and outsider cases.
- **Client Hydration**: Client components use `useSyncExternalStore` for SSR-safe hydration markers (`data-hydrated="true"`) to prevent premature browser form submissions before React attaches event listeners.
- **Fast Quality Checks**: Ensure necessary tests are updated before running quality checks:
  - `npm run lint` (ESLint with Next.js & React 19 rules)
  - `npm run audit:ui` (Diff-scoped UI audit for hardcoded hexes, contrast floor, static dropshadows, and duplicate JSX blocks)
  - `npm run typecheck` (TypeScript)
  - `npm test` (Fast Vitest unit and component tests)
  - `npm run test:simulation` (When rating or matchmaking algorithms are modified)
  - `npm run test:e2e -- --workers=4` (Optional / on-demand only; update relevant tests before running, and do not run automatically every time)

## 3. UI, Copy & Design Guidelines
- **Keep Descriptions Short**: Keep UI copy brief and scannable (checked automatically by `long-ui-copy` in `npm run audit:ui` / `.agents/hooks.json`). Target limits:
  - Headings / titles: 2–4 words (≤ 30 chars)
  - Card / banner descriptions: 0–1 line, ≤ 8 words (≤ 50 chars); omit entirely if the heading + button already make the action clear
  - Modal / empty-state body: 1 short sentence, ≤ 12 words
  - Buttons: 1–3 words; helper/hint text: ≤ 8 words
  - One idea only (no comma lists of benefits)
- **No Unnecessary or Redundant Labels / Badges**: Do not add useless eyebrow pills, redundant category badges, or decorative status tags in modals, cards, or dialogs (e.g. adding a "Possible Duplicate" badge right above a clear title like "Same game?"). Keep dialogs, headers, and UI copy clean, direct, and uncluttered.
- **Enforce Single Entry Points**: Each user action must have exactly one trigger per screen. Never duplicate actions across top bars, cards, and context menus.
- **Limit Primary CTAs**: Use at most one primary action button per view. Demote secondary actions to a single overflow (...) menu.
- **No Dropshadows on Non-Clickable Elements**: Maintain the neobrutalist aesthetic with crisp black borders, but do not apply dropshadows (such as offset box-shadows) to static containers, cards, sections, or badges if the element is not clickable. Reserve dropshadows exclusively for interactive/clickable elements (such as buttons, clickable cards, or active controls). Static boxes should rely on crisp black borders without dropshadows.
- **Always Check & Reuse Shared UI Components First**: Before writing any new UI component, control, tab bar, modal, input, or styled markup, you MUST inspect `src/components/ui/` and the Component Inventory in `DESIGN.md` (as well as sibling screens implementing the same pattern). Reuse the existing shared primitive — or extend it with a `variant` / `size` prop (for example, `SegmentedTabs` with `variant="pill"` or `variant="segmented"`) — rather than building a one-off copy. When you extract or extend a shared UI primitive, update `DESIGN.md` and refactor existing copies to use it. Always use semantic color tokens (`bg-canvas`, `bg-surface`, `bg-accent`, `text-ink`, `border-ink`, etc.) rather than hardcoded hex values. After editing files under `src/components/` or `src/app/`, run `npm run audit:ui` (also triggered automatically by `.agents/hooks.json` on turn stop) and use the `ui-audit` skill for a fresh-context semantic deduplication pass (escalating to `impeccable` for deeper visual/UX audits).

## 4. GitHub Issues, Branching & Git Commit Guidelines
- **Create Issue for Major Requests**: Create a GitHub issue for each major user request before starting work. Keep track of the issue number for all subsequent work.
- **Branch for Iterative Work**: If an issue or request may require multiple iterations, experimentation, or extensive changes, create and move the work to a dedicated feature branch (e.g. `<issue-number>-<description>`).
- **Tag Issue in Every Commit**: On each commit, tag the relevant issue number along with a clear, detailed description of the changes (e.g. `#42: Add round-robin scheduling and balance court rest periods`).
- **Update Issues with Conversation Discussions**: Keep the GitHub issue updated with decisions, architectural choices, and context discussed during the conversation (via issue description updates or issue comments).
- **Commit Per User Request**: Make a separate Git commit each time the user asks to make a change.
- **Commit Page Documentation with Behavior**: Every commit that changes a user-facing page or flow must include the updated or newly created documentation for each affected page in `docs/pages/`, along with all affected E2E updates.
- **Refactors Prove Themselves**: keep a refactor in its own PR, apart from behaviour changes. Existing action and E2E tests pass with their assertions unchanged; name any behaviour difference in the PR.
- **Issues Close at `main`**: PRs target `development`. Write "Part of #N" in the PR and leave the issue open until `development` reaches `main`.
- **Placeholder Values Only**: this repo is public. Tests, fixtures, docs and screenshots use obviously made-up values (`player@example.com`, `test-password-1`); GitGuardian fails a PR for realistic-looking ones, even in an earlier commit.
- **Keep This File Current**: when a change sets or replaces a convention, edit its entry here in the same PR, and link the issue. Prefer an ESLint rule or a test where one can enforce it.
- **Commit Message Style**: Do not add prefixes like `bug(...)`, `fix(...)`, `feat(...)`, etc. Explain the change made in plain, descriptive language alongside the issue tag.

## 5. Mobile App Migration (PWA to React Native)

`apps/mobile` is an Expo app that must match the PWA in `apps/web`. Read `MIGRATIONS.md` for progress and known gaps before starting.

### Match the PWA by running it
The running PWA is the reference. Do not port a screen from its source code alone, and do not call it matched until you have compared screenshots of both apps.

1. **Start both apps** against a throwaway local database filled with made-up players: `node scripts/parity/up.mjs --slot 1` (see `scripts/parity/README.md`). It seeds a Harry Potter themed club, Dumbledore's Army, so both apps show the same account and data. Add data and screens in `scripts/parity/seeds/` and `scripts/parity/screens/`, and save side-by-side images with `node scripts/parity/capture.mjs`.
2. **Open the PWA first**, in a browser at 390×844, and go to the screen.
3. **Use it and take screenshots of its behavior.** Capture the first view, then each state you can reach: scrolled, every tab, open sheets and menus, filled forms, validation errors, empty and loading states, and the result of each action. Note what each tap does and where it goes.
4. **Read the PWA code** for that screen to find rules a screenshot can't show, such as permissions, polling and copy variants.
5. **Build or fix the mobile screen**, reusing `apps/mobile/src/components/ui/`, `@relly/design-tokens` and `@relly/core`.
6. **Repeat the same steps in the mobile app** and take a screenshot at each one:
   ```bash
   xcrun simctl openurl booted "exp://127.0.0.1:8081/--/<route>"
   xcrun simctl io booted screenshot <name>.png
   ```
7. **Open each pair of screenshots and compare them.** Check layout, spacing, fonts, colors, icons, copy and data, then whether each action had the same result. Fix the differences and capture again until only native ones remain, such as the status bar, keyboard and share sheet.
8. **Record the result** in `docs/mobile-visual-parity.md`: the states you compared, the device, and any difference left. Write "Verified" only for states you compared. Update `MIGRATIONS.md` if a gap opened or closed.

The parity tool compares the PWA with a browser build of the mobile app. That is enough for layout, copy, data and most behavior, but not for native parts such as sign-in prompts, keyboards and push alerts. Write "compared in a browser build" for those checks, and "verified" only after using a device or simulator.

Repo screenshots are public: commit only ones showing made-up players, groups and ratings. Put working captures outside the repo.

### Mobile code rules
- **API** (#352): mobile reads and writes go through `/api/v1` and `@relly/api-client`. A route wraps its handler in `withApiV1`, parses with Zod, checks `can()`, and calls the same domain service as the web action. Put rules in the service, never in the route or the app. Hide private fields on the server, not in the app.
- **Finish the whole path**: a control must do what it says. Check that a switch is saved on the server and that a queued write is both added and sent.
- **Pressable styles**: never use `style={({ pressed }) => ...}` on `Pressable`; NativeWind drops those styles. Style a child `<View>` from render-prop children instead.
- **Fonts**: use `RellyText`, and choose a weight by font face name, never `fontWeight`.
- **Transforms**: never pass `transform: undefined`; pass zero offsets.
- **Branches**: branch from `202-react-native-migration` and merge back into it, not into `development`.
- **Shadows**: use `hardShadow()` (`@/lib/hard-shadow`), on clickable elements only.
- **Checks**: run `pnpm lint`, `pnpm typecheck`, `pnpm audit:ui` and `pnpm --filter @relly/mobile test`. All four cover `apps/mobile`. `audit:ui` reads color and duplication rules there, but not shadows on static boxes, so check those by hand.

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
