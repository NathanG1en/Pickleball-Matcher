# Code Review: Architectural Gaps & Next Steps

- **Reviewed commit:** `main` @ `21143486`
- **Date:** 2026-12-23
- **Scope:** Separation of concerns, readability, consistency, and maintainability across `src/` (~90.8k LOC).

The recent P1 architecture refactors (#224–#235) established strong patterns (composition root, `GroupAccess` policy, `runAction` boundary, `OpenPlaySession` aggregate, savepoint-aware transactions, ESLint layering). The main issue now is **unevenness**: refactored slices follow the new architecture while older/larger slices still follow the pre-refactor style.

---

## Already Covered by Open Issues

Do not open duplicate issues for these; fold the notes below into the existing work:

- **#233 (Break up session and open play manager client components)**
  - `src/app/g/[groupId]/sessions/[sessionId]/session-manager-client.tsx` is still **2,075 lines** (22 `useState` calls, ~45 imports).
  - `src/app/g/[groupId]/sessions/[sessionId]/open-play-manager-client.tsx` is still **1,226 lines** (13 `useState` calls).
  - **Guidance:** Extracting pure helpers and hooks that still require 9+ setter props (e.g., `useOpenPlaySync`) leaves glue in the parent. Split by **UI mode / surface** (active session shell vs. completed/revision view vs. modal/sheet controllers) rather than just extracting more hooks.
- **#224 (Split DomainRepository by area)**
  - `DomainRepository` (`src/lib/domain/repositories.ts`) is still intersected as one God Interface.
  - `src/test-support/in-memory-repositories.ts` is **2,243 lines** in a single file.
- **#215 (#208–#211) (Polls modularization)**
  - Covers `CourtPollClient` and poll API route deduplication.
- **#234 (Live session sync)**
  - Good place to add backoff/error handling in `src/components/sessions/open-play/use-open-play-sync.ts:79-81` instead of silently swallowing fetch/JSON errors in `catch {}`.

---

## Gaps Not Covered by Open Issues (New Issue Candidates)

### 1. Thin out remaining fat Server Actions into domain services
- **Problem:** Two eras coexist in `src/app/actions/`:
  - **Thin (target pattern):** `open-play.ts` (401L), `results.ts` (136L) — parse input, resolve `GroupAccess`, call a domain service, revalidate.
  - **Fat (legacy pattern):** `players.ts` (1,104L), `player-account.ts` (931L), `training.ts` (875L), `sessions.ts` (780L). For example, `recordTrainingResultAction` (`src/app/actions/training.ts:45-130`) resolves actors, looks up roster membership, computes metrics, checks personal bests, and queries weekly plans directly inside a `"use server"` file.
- **Next steps:**
  - Extract domain orchestration out of `actions/training.ts`, `actions/players.ts`, and `actions/player-account.ts` into domain services (e.g., `TrainingService`, `PlayerAccountService`) matching `OpenPlayService` / `GuestIdentityService`.
  - Keep `src/app/actions/` strictly as thin transport boundaries (Zod parse -> auth -> service call -> `revalidatePath`).

### 2. Standardize one service-layer refusal/error convention
- **Problem:** Three different conventions are used for expected business-rule failures:
  - `src/lib/domain/open-play-service.ts` returns `{ ok: false, error }` (`OpenPlayResult<T>`) and only throws on unexpected failures.
  - `src/lib/domain/session-service.ts` throws `DomainError`.
  - `src/lib/polls/repository.ts` throws `PollError`.
- **Next steps:**
  - Decide on a single convention for expected refusals vs. unexpected rollback-worthy errors across domain services.
  - Align existing services to it and document the rule in `AGENTS.md`.

### 3. Narrow service repository dependencies & split monolithic non-core files
- **Problem:**
  - `SessionService` and `OpenPlayService` still accept the full `DomainRepository` instead of area-scoped interfaces (unlike `GroupAccess`, which narrows via `Pick<GroupRepository, "getGroup" | "isGroupOrganizer" | "listPlayers">`).
  - `src/lib/polls/repository.ts` (**1,782 lines**) bundles `PollError`, param/result interfaces, `CourtPollRepository`, and the entire `PostgresCourtPollRepository` implementation in one file.
  - `src/lib/domain/types.ts` (**727 lines**) is a single barrel for every domain area.
- **Next steps:**
  - Narrow domain service constructor types to only the repository area interfaces they require.
  - Split `src/lib/polls/repository.ts` into interface/types and Postgres implementation (or by sub-concern).
  - Split `src/lib/domain/types.ts` by domain area to mirror the repository split (re-exporting from `types.ts` if needed for gradual migration).

### 4. Break up remaining >1,000-line client components & fat dashboard page
- **Problem:** Outside #233, several high-churn UI files are oversized:
  - `src/components/groups/import-players-panel.tsx` (1,196 lines)
  - `src/components/rounds/current-round.tsx` (1,161 lines)
  - `src/components/players/user-settings-modal.tsx` (1,127 lines, 22 `useState` calls)
  - `src/components/groups/group-organizers-panel.tsx` (1,050 lines)
  - `src/app/g/[groupId]/(dashboard)/page.tsx` (677 lines, 30+ imports — mixes data-loading orchestration, view-model shaping like `openPlayGamesAsOneGroup`, and JSX)
- **Next steps:**
  - Extract a `loadGroupDashboardData` loader from `src/app/g/[groupId]/(dashboard)/page.tsx`.
  - Split the >1,000-line client components by tab/step/sub-flow, prioritizing highest-churn files (`current-round.tsx`, `user-settings-modal.tsx`).

### 5. Small hygiene fixes (fold into existing issues/PRs)
- **Consistent `ActionResult` imports:** Some actions import `ActionResult` from `@/app/actions/auth` (`players.ts`, `sessions.ts`) instead of `@/app/actions/action-result`. Standardize on `@/app/actions/action-result`.
- **Polling error backoff:** `src/components/sessions/open-play/use-open-play-sync.ts:79-81` silently catches fetch/parse failures without backoff (fold into #234).

---

## Explicitly Skip for Now (Low ROI)

- `src/lib/recap/recap-engine.ts` (1,991L) & `src/components/recap/recap-pages.tsx` (1,994L) — large, but flat, low-coupling, and seasonal/low-churn.
- `src/components/ui/icons.tsx` (684L) — fine as a single icon module.
