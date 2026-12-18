# React Native (Expo) Mobile App & Monorepo Migration Plan

**Tracking Issue:** `#202`  
**Branch:** `202-react-native-mobile-plan`  
**Target Stack:** Expo (React Native, TypeScript, Expo Router, EAS Build/Submit) in a shared workspace monorepo alongside the existing Next.js 16 web app.

---

## 1. Executive Summary & Architectural Baseline

Pickleball-Matcher is well-positioned for a React Native mobile app because its domain and business logic are already cleanly decoupled from Next.js UI.

### Current Codebase Audit
| Layer | Current Footprint | Mobile Portability |
| :--- | :--- | :--- |
| **Domain & Algorithms** (`src/lib/`) | 88 TypeScript files | **~67 files are 100% pure TypeScript** (matchmaking, ELO/synergy replay, tournaments, training calculators, Zod schemas, formatting). Immediately shareable. |
| **Server-Only Libs** (`src/lib/auth/`, `src/lib/db/`) | 6 files import `server-only`, `next/*`, or `node:*` | Stay in the web/backend app (`apps/web`). |
| **Browser Storage / Drafts** (`src/lib/storage/`, `src/lib/rounds/`) | 15 files reference `localStorage`, `window`, or `document` | Extract behind a small `KeyValueStorage` interface (`localStorage` on web, MMKV / AsyncStorage on mobile). |
| **Mutations & Reads** (`src/app/actions/`, `src/app/**/page.tsx`) | 27 pages + 112 exported Server Action functions across 13 files; only 4 HTTP API routes | **Primary prerequisite:** React Native cannot call Next.js Server Actions or Server Components directly. Must expose a versioned JSON API (`/api/v1/...`). |
| **UI Components** (`src/components/`) | 134 React DOM components (Tailwind v4, `react-modal-sheet`, `lottie-web`) | Rebuilt in React Native primitives (`View`, `Text`, Expo Router, native bottom sheets, `lottie-react-native`), reusing design tokens and UX rules. |

### Key Strategic Decisions
1. **Keep Next.js on Netlify + Neon as the single backend.** No separate backend rewrite. Expose `/api/v1/*` Route Handlers in Next.js that delegate to the same `SessionService` and `PostgresRepositories` used by Server Actions.
2. **Use a pnpm (or npm) workspace monorepo** (`apps/web`, `apps/mobile`, `packages/*`) so web and mobile share TypeScript types, Zod schemas, matchmaking/temporary-session logic, API client, and design tokens with atomic PRs.
3. **Ship in vertical slices, not a big-bang rewrite.** Launch Phase 1 around the high-frequency **court-side loop** (Auth → Groups → Live Session / Open Play / Scoring / Attendance → Quick Temporary Session), then add secondary surfaces (Training, Tournaments, Recap, full Settings) in subsequent releases.

---

## 2. Target Monorepo Structure

```text
pickleball-matcher/
├── apps/
│   ├── web/                     # Existing Next.js 16 app (Netlify prod + Cloudflare preview)
│   │   ├── src/app/
│   │   │   ├── api/v1/          # New mobile-ready versioned JSON API
│   │   │   ├── actions/         # Existing Server Actions (gradually share handlers with api/v1)
│   │   │   └── ...
│   │   ├── migrations/
│   │   ├── scripts/
│   │   ├── tests/
│   │   ├── netlify.toml
│   │   └── wrangler.jsonc
│   └── mobile/                  # New Expo (React Native) app for iOS & Android
│       ├── app/                 # Expo Router file-based navigation
│       ├── src/
│       │   ├── components/      # Neobrutalist RN primitives & feature components
│       │   ├── hooks/           # TanStack Query hooks + live session sync
│       │   └── storage/         # SecureStore (JWT) + MMKV/AsyncStorage (drafts/prefs)
│       ├── app.config.ts
│       └── eas.json
├── packages/
│   ├── core/                    # Pure TS domain, matchmaking, rating/synergy, tournament,
│   │                            # training calculators, Zod validation schemas, storage interfaces
│   ├── api-client/              # Typed fetch client + DTOs shared between mobile (and optional web)
│   └── design-tokens/           # Shared neobrutalist palette, typography scale, spacing, radii
├── docs/
├── package.json                 # Workspace root (scripts + Turborepo or workspace filters)
└── pnpm-workspace.yaml          # (or npm workspaces)
```

### Deployment & CI Preservation Checklist
- **Netlify (Production):** Configure `base = "apps/web"` (or root workspace build command `pnpm --filter web build`) in `netlify.toml` and verify `npm run db:migrate && npm run build` still runs cleanly on Node 22.
- **Cloudflare Workers (Dev Previews):** Update `.github/workflows/deploy-cloudflare.yml` and `preview-cloudflare-recap.yml` working directory / workspace filter so OpenNext builds `apps/web`.
- **GitHub Actions CI (`.github/workflows/ci.yml`):** Add path-scoped jobs so web-only PRs don't pay for mobile typecheck/test overhead and mobile-only PRs don't run web E2E tests.
- **Mobile Delivery:** Use **EAS Build** (TestFlight for iOS, Internal Testing track for Android) and **EAS Update** for OTA JavaScript/asset fixes between store releases.

---

## 3. Phased Migration Roadmap

### Phase 0: Monorepo Restructure & Shared Core Extraction (No User-Facing Changes)
**Goal:** Move the existing web app into the monorepo without breaking production deploys, tests, or developer velocity.

1. **Workspace scaffolding**
   - Set up workspace config (`pnpm-workspace.yaml` or npm workspaces) + Turborepo (optional, helpful for cached typecheck/lint/test).
   - Move current app into `apps/web` (or keep root temporarily and add `packages/` first, then move `apps/web` once packages stabilize).
   - Verify `lint`, `typecheck`, `test`, `test:simulation`, Netlify build, and Cloudflare worker build all pass.
2. **Extract `packages/core`**
   - Move pure TypeScript modules from `src/lib/`:
     - `domain/types.ts`, `domain/errors.ts`, `domain/leaderboard.ts`, `domain/rating-display.ts`, `domain/rating-replay.ts`, `domain/synergy-replay.ts`, `domain/session-highlights.ts`, `domain/training-calculator.ts`, `domain/training-history.ts`, `domain/drill-skill-levels.ts`, `domain/default-challenges.ts`, `domain/avatar.ts`, `domain/player-import.ts`
     - `matchmaking/*`
     - `synergy/*`
     - `tournament/*`
     - `validation/*` (Zod schemas)
     - `rounds/first-serve.ts`, `rounds/kept-lineup.ts`
     - `sessions/duplicate-games.ts`, `sessions/play-count.ts`, `sessions/stale-session.ts`
     - `temporary/types.ts`, `utils/date.ts`, `utils/format-name.ts`, `utils/idempotency.ts`, `privacy/profile-visibility.ts`
   - Introduce a `StorageAdapter` interface for the 15 browser-storage files (`score-drafts.ts`, `lineup-draft.ts`, `recent-groups.ts`, `pinned-players.ts`, `dismissed-duplicates.ts`, `ui-preferences.ts`) so web passes `localStorage` and mobile passes MMKV/AsyncStorage.
3. **Extract `packages/design-tokens`**
   - Export the neobrutalist design tokens from `src/app/globals.css`:
     - Colors: `#f7f4ee` (canvas), `#FFFDF7` (cream), `#000000` (black), `#ccff00` (lime), `#10b981` (emerald), `#fde047` (yellow), `#ff6b6b` (coral), `#7dd3fc` (sky).
     - Typography families: `Plus Jakarta Sans`, `JetBrains Mono`, `Space Grotesk`, `Anton`, `Barlow Condensed`, `Atkinson Hyperlegible`.
     - Border widths, radii, and interactive-only offset shadow tokens.

**Exit Criteria:** Web app builds, passes all existing unit/integration/simulation tests, and deploys identically to Netlify and Cloudflare Workers.

---

### Phase 1: Mobile-Ready Auth & Versioned JSON API (`/api/v1`)
**Goal:** Give mobile clients clean, authenticated, versioned HTTP endpoints without duplicating business logic.

1. **Dual-Mode Auth (Cookie + Bearer JWT)**
   - Extend `getActivePlayerAccountId()` in `src/app/actions/action-context.ts` (and a shared `api-auth.ts` helper) to accept `Authorization: Bearer <jwt>` in addition to the `player_session` `httpOnly` cookie.
   - Reuse the existing HS256 JWT minting/verification in `src/lib/auth/player-session.ts`.
   - Add mobile auth endpoints:
     - `POST /api/v1/auth/login` → returns `{ token, expiresAt, account }`
     - `POST /api/v1/auth/signup` → creates account + triggers Neon Auth email verification OTP
     - `POST /api/v1/auth/verify-email` / `POST /api/v1/auth/forgot-password` / `POST /api/v1/auth/reset-password`
     - `GET /api/v1/auth/me` → returns current player profile + session status
     - `POST /api/v1/auth/oauth/google` → verifies native Google ID token and returns app JWT (or pending signup token)
     - `POST /api/v1/auth/oauth/apple` → **Required by Apple App Review (Guideline 4.8)** because Google Sign-In is offered. Verifies Apple identity token, links/creates `player_accounts` row (requires a small DB migration adding `apple_sub` alongside Google identity).
   - Decide token lifecycle: 30-day JWT stored in `expo-secure-store` (Keychain/Keystore) with silent refresh endpoint `POST /api/v1/auth/refresh`.
2. **Core Domain API Routes (`/api/v1/...`)**
   - Build thin Route Handlers that validate with `packages/core` Zod schemas, check permissions via `requireGroupPermission` / `requirePlayer`, and call `SessionService` / `PostgresRepositories`:
     - **Home & Groups:** `GET /api/v1/groups`, `POST /api/v1/groups`, `GET /api/v1/groups/[groupId]`, `POST /api/v1/groups/[groupId]/join`, `GET/POST /api/v1/groups/[groupId]/players`
     - **Structured Sessions:** `POST /api/v1/groups/[groupId]/sessions`, `GET /api/v1/groups/[groupId]/sessions/[sessionId]`, `POST .../rounds/propose`, `POST .../rounds/start`, `POST .../rounds/complete`, `POST .../rounds/next`, `POST .../rounds/undo`, `POST .../rounds/reshuffle`, `POST .../results`, `PATCH .../attendance`, `POST .../end`
     - **Open Play Sessions:** `POST /api/v1/groups/[groupId]/open-play`, `POST .../join`, `POST .../games`, `PATCH .../games/[gameId]`, `DELETE .../games/[gameId]`, `POST .../end`
     - **Live Sync:** Reuse/expose existing `live-stamp` and `open-play-sync` endpoints with Bearer auth support.
     - **Temporary Sessions:** Local-only on device using `packages/core` matchmaking + `POST /api/v1/temporary/save` to convert into a permanent group.
   - Standardize JSON envelope (`{ ok: true, data }` / `{ ok: false, error, code }`) and HTTP status codes (`401`, `403`, `404`, `409`, `422`).
3. **Create `packages/api-client`**
   - Typed HTTP client wrapping `fetch` with automatic Bearer header injection, `401` handling, and request idempotency keys (`packages/core/utils/idempotency`).

**Exit Criteria:** Full integration test coverage for `/api/v1/*` auth + core session flows; mobile client can run an end-to-end session purely over HTTP.

---

### Phase 2: Expo App Foundation & Core Court-Side MVP (v1.0)
**Goal:** Ship a fast, polished iOS & Android v1.0 focused on what players actually do at the courts.

1. **Expo Project Setup (`apps/mobile`)**
   - Initialize Expo SDK (latest stable) with TypeScript, **Expo Router** (typed file-based routing), **TanStack Query** (caching, optimistic updates, background refetch), and **Reanimated + Gesture Handler**.
   - Styling: **NativeWind v4** (preserves Tailwind muscle memory) or typed `StyleSheet` powered by `packages/design-tokens`.
   - Native equivalents for web UI libraries:
     - `react-modal-sheet` → `@gorhom/bottom-sheet` (or `react-native-true-sheet`)
     - `lottie-web` → `lottie-react-native`
     - `qrcode` → `react-native-qrcode-svg` + native `Share.share()`
     - Fonts → `expo-font` with Plus Jakarta Sans, JetBrains Mono, Space Grotesk
     - Haptics → `expo-haptics` on score entry, round start, and match completion
   - Universal Links / App Links (`associatedDomains` on iOS, `intentFilters` on Android) for `/g/[groupId]/join` and `/s/[shareId]`.
2. **Core MVP Screens (Ported First)**
   - **Auth:** Login, Sign up, Email OTP verification, Google Sign-In, Sign in with Apple, Forgot/Reset password.
   - **Home Tab:** Your Groups list, recent groups, quick-start Temporary Session.
   - **Group Dashboard:** Active session banner, Leaderboard, Past Sessions list, Roster view, Share/QR join modal, Start Session flow (Structured & Open Play).
   - **Live Session Screen (Highest Priority):**
     - Court cards, matchup display, first-serve indicator, stay-together badges.
     - Fast score entry with local draft persistence (survives app kill / poor court Wi-Fi) and optimistic submission with idempotency retry.
     - Round controls (Propose, Reshuffle, Start Next Round, Undo Latest Round, Mid-session attendance / guest add, End Session).
     - Live polling via `live-stamp` / `open-play-sync` paused automatically when app is backgrounded (`AppState`).
   - **Temporary Session (Offline-First):** Runs 100% locally via `packages/core` matchmaking even with zero cell service, with "Save as Group" when online.
   - **Profile Tab:** Own profile, rating & stats summary, avatar picker, privacy toggle, sign out.

**Exit Criteria:** Internal TestFlight (iOS) & Play Store Internal Testing (Android) builds validated on real devices at the courts.

---

### Phase 3: Feature Parity & Native-Only Enhancements (v1.1+)
**Goal:** Bring remaining web features to mobile and add capabilities that justify a native app.

1. **Secondary Surfaces (Add incrementally via `/api/v1` endpoints + mobile screens)**
   - **Training Hub:** Weekly plans, drill logger, personal bests, trend charts (`victory-native` or `react-native-gifted-charts`), partner drill requests.
   - **Tournaments:** Standard brackets and team tournaments (`src/app/actions/tournaments.ts`).
   - **Group Management:** Organizers & granular permissions, guest linking/merging, bulk player import.
   - **Pickleball Recap:** Interactive recap book + native image share card (`react-native-view-shot` + `expo-sharing`).
   - **Player Discovery:** Find players, public profiles, public group directory.
2. **High-Value Native Capabilities**
   - **Offline Queue:** Queue score submissions when court Wi-Fi drops and flush automatically on reconnect (`@react-native-community/netinfo` + TanStack Query offline mutation persistence).
   - **Push Notifications (`expo-notifications`):** "Your round is up on Court 2", partner drill requests, and group invites.
   - **Keep-Awake Mode (`expo-keep-awake`):** Optional setting during an active organizer session so the screen doesn't sleep mid-round.
   - **iOS Live Activities (Future):** Show current court assignment and partner on the Lock Screen / Dynamic Island during an active session.

---

## 4. iOS vs. Android Platform Differences

With React Native (Expo), **~90–95% of the codebase is identical** across iOS and Android. The remaining **~5–10%** consists of platform configuration and targeted `Platform.OS` handling:

| Area | iOS | Android | Implementation Notes |
| :--- | :--- | :--- | :--- |
| **Sign-In** | Sign in with Apple (required) + Google + Email | Google + Email (Apple hidden) | Conditionally render Apple Sign-In via `Platform.OS === "ios"`. Configure separate Google OAuth client IDs (iOS bundle ID vs. Android package + SHA-1). |
| **Neobrutalist Shadows** | Crisp `shadowOffset` / CSS `boxShadow` | CSS `boxShadow` (RN 0.76+ New Arch) or offset backing `<View>` | Avoid Android `elevation` (renders soft Material blur). Use RN New Architecture `boxShadow` or a shared offset shadow wrapper so interactive shadows look identical on both platforms. |
| **Back Navigation** | Swipe-from-edge gesture | System hardware/gesture Back button | Intercept Android back events in bottom sheets and active score drafts so players don't accidentally exit a live round. |
| **Keyboard & Safe Areas** | Notch / Dynamic Island / Home Indicator | Status bar + bottom system nav bar + `softwareKeyboardLayoutMode` | Handle once at the app shell via `react-native-safe-area-context` and `react-native-keyboard-controller`. |
| **Custom Fonts** | Resolves `fontWeight` on base family | Requires explicit weight-mapped font family names | Map weights (`PlusJakartaSans-Regular`, `-Bold`, etc.) once inside the shared `Text` primitive. |
| **Deep Links** | Universal Links (`/.well-known/apple-app-site-association`) | App Links (`/.well-known/assetlinks.json`) | Both hosted on the web domain (`apps/web/public/.well-known/`) and routed through Expo Router. |
| **Push Notifications** | APNs credentials | Firebase Cloud Messaging (FCM) | Single JS API via `expo-notifications`; platform credentials managed in EAS. |
| **Store Accounts** | Apple Developer Program (\$99/year) | Google Play Console (\$25 one-time) | New personal Google Play accounts require a 14-day closed test with 12 testers before production launch. |
| **OS-Exclusive Extras** | Lock Screen Live Activities / Apple Watch (future) | Ongoing Notifications / Wear OS (future) | Optional Phase 3+ enhancements; isolated behind platform-specific modules. |

---

## 5. Mobile Testing & App Store Submission Checklist

### 5.1 Apple App Store Review Requirements
Apple does **not** require a mandatory beta period or minimum tester count, but Apple's human App Review team installs and manually tests every submission on real devices (typically 24–48 hours). Verify every item below before submitting:

- [ ] **Working Demo Account:** Provide test credentials and step-by-step instructions in App Store Connect review notes so reviewers can test logged-in flows (groups, live sessions, scoring).
- [ ] **Sign in with Apple (Guideline 4.8):** Present and functional on iOS (mandatory because Google Sign-In is offered).
- [ ] **In-App Account Deletion (Guideline 5.1.1(v)):** Users must be able to permanently delete their account directly inside the app (not just via email/support).
- [ ] **Completeness & Stability (Guideline 2.1):** Zero crashes, dead buttons, broken links, or "coming soon" placeholder screens.
- [ ] **Native Functionality (Guideline 4.2):** Native Expo screens, native bottom sheets, haptics, and offline Temporary Sessions ensure the app is not flagged as a thin WebView wrapper.
- [ ] **Screen Sizes & iPad Compatibility:** Test small (iPhone SE) to large (Pro Max) screens, Dynamic Type font scaling, and iPhone-scaled compatibility mode on iPad so modals and headers never clip.
- [ ] **IPv6 & Offline Resilience:** Confirm the app handles IPv6-only networks and offline states gracefully without crashing or infinite loading spinners.
- [ ] **Privacy & Permissions:** Hosted Privacy Policy URL, accurate App Privacy "nutrition labels" in App Store Connect, clear `Info.plist` permission strings (Camera for QR join, Notifications), and clean fallback if denied.

### 5.2 Beta Distribution
- **Apple TestFlight:**
  - *Internal Testing* (up to 100 App Store Connect team members): Instant delivery after `eas build`, no Apple review. Use for daily device testing.
  - *External Testing* (up to 10,000 testers): Distribute to real pickleball groups for court testing; only the first build of a new version requires a quick Beta App Review.
- **Google Play Closed Testing:**
  - Run a 14-day closed test with at least 12 opted-in Android testers (required for new personal Play Console accounts before production access).

### 5.3 QA Testing Pyramid
1. **Shared Domain & Algorithm Tests:** Continue running Vitest unit and simulation tests on `packages/core` (matchmaking, ratings, synergy).
2. **Mobile E2E Smoke Tests (Maestro):** Author lightweight YAML flows (sign in → open group → start session → enter scores → complete round) and run on iOS Simulator / Android Emulator in CI.
3. **Real-Device Court Testing:** Validate on physical phones at actual courts for:
   - Outdoor sunlight legibility
   - Flaky Wi-Fi / cellular handoffs during score submission and draft recovery
   - One-handed score entry and keyboard avoidance
   - App backgrounding/resuming mid-round (`live-stamp` sync recovery)

---

## 6. Risks, Gotchas & Open Decisions

| Area | Risk / Consideration | Mitigation |
| :--- | :--- | :--- |
| **Apple App Review** | Guideline 4.8 requires **Sign in with Apple** if Google Sign-In is present. | Implement Apple OAuth in Phase 1 before submitting to TestFlight external / App Store review. |
| **Account Deletion** | Apple & Google Play both require an **in-app account deletion** flow if the app supports account creation. | Verify/add an account deletion endpoint + confirmation UI in Profile settings before store submission. |
| **Server Actions vs. API Duplication** | Maintaining separate logic in `src/app/actions/` and `src/app/api/v1/` could drift. | Extract shared server handler functions (e.g., `src/server/handlers/...`) called by both Server Actions and `/api/v1` Route Handlers. |
| **React / Next.js / Expo Version Alignment** | Web is on React 19.3 + Next 16.3; Expo SDK pins a specific React version. | Use workspace isolation (`nohoist` / pnpm strict `node_modules`) so `apps/web` and `apps/mobile` don't fight over React versions while `packages/core` remains framework-agnostic (zero React dependency). |
| **Netlify & Cloudflare Builds** | Moving to `apps/web` changes relative paths in `netlify.toml`, `wrangler.jsonc`, and `scripts/migrate.js`. | Test both Netlify preview deploys and Cloudflare worker builds in Phase 0 before writing any mobile code. |

---

## 7. Recommended Next Steps to Kick Off

1. Confirm workspace package manager (**pnpm** recommended for strict React version isolation between Next 16 and Expo).
2. Confirm Phase 1 MVP scope (Auth + Groups + Live Structured/Open Play Sessions + Temporary Session + Profile).
3. Decide whether to start **Phase 0** (extracting `packages/core` and verifying Netlify/Cloudflare builds) on this branch or split each phase into its own child issue/PR linked to `#202`.
