# React Native (Expo) Mobile App & Monorepo Migration Plan

**Umbrella Issue:** `#202`
**Umbrella Branch:** `202-react-native-migration` (branched from `development`; section branches merge into this branch)
**Child Phase Issues:**
- **Phase 0 (`#351`):** pnpm monorepo, `apps/web` move, shared `packages/core` & `packages/design-tokens`
- **Phase 1 (`#352`):** Dual-mode auth (cookie + Bearer JWT), Sign in with Apple, account deletion, `/api/v1/*`, `packages/api-client`
- **Phase 2 (`#353`):** Expo (React Native) court-side MVP for iOS & Android (v1.0)
- **Phase 3 (`#354`):** Feature parity (Court Polls, Training, Tournaments, Recap, Group Admin, Discovery) + native enhancements (v1.1+)

**Target Stack:** Expo (React Native, TypeScript, Expo Router, TanStack Query, Reanimated + Gesture Handler, EAS Build/Submit) in a `pnpm` workspace monorepo alongside the existing Next.js 16 web app (Relly).

---

## 1. Executive Summary & Architectural Baseline

Relly is well-positioned for a React Native mobile app because its domain rules, authorization, and persistence are already decoupled from Next.js UI:

- **Domain Services (`src/lib/domain/*-service.ts`):** `SessionService`, `OpenPlayService`, `TournamentService`, `TrainingService`, `RosterService`, `PlayerAccountService`, `GuestIdentityService`, `PartnerRequestService`, and `SessionAdminService` encapsulate business rules and throw `DomainError` refusals.
- **Centralized Authorization (`src/lib/auth/group-access.ts`):** `can(access, action)` and guards (`requireOrganizer`, `requireGroupPermission`, etc.) enforce permissions in one place.
- **Pure Domain & Algorithms (`src/lib/`):** Matchmaking, ELO/synergy replay, DUPR formatting, rating display, Zod validation schemas, and pure session/round/temporary helpers have zero React or Next.js dependencies.
- **In-Place Live Polling (`use-live-session-sync.ts`, `use-open-play-sync.ts`):** Both regular sessions and Open Play already use lightweight snapshot polling endpoints, which map cleanly to TanStack Query + `AppState` pause/resume on mobile.
- **Canonical Design System (`DESIGN.md`):** Light-only neobrutalist tokens, contrast floor, interactive-only dropshadows, and typography (`Barlow Condensed`, `Plus Jakarta Sans`, `JetBrains Mono`, `Bricolage Grotesque`).

### Key Strategic Decisions
1. **Keep Next.js on Netlify (prod) + Neon Postgres as the single backend.** Expose thin `/api/v1/*` Route Handlers in Next.js that delegate to the exact same domain services and `can()` guards used by Server Actions.
2. **Use `pnpm` workspaces** (`apps/web`, `apps/mobile`, `packages/*`) for strict React version isolation between Next.js 16 (React 19.3) and Expo SDK, while keeping `packages/core` and `packages/design-tokens` framework-agnostic.
3. **Move web into `apps/web` upfront in Phase 0** so deployment, CI, and workspace paths settle once before mobile code is added.
4. **Ship in vertical slices:** Launch v1.0 around the high-frequency **court-side loop** (Auth → Home/Groups → Group Dashboard → Live Structured & Open Play Sessions → Offline-First Temporary Sessions → Profile), then add secondary surfaces and native extras in v1.1+.

---

## 2. Target Monorepo & Branching Structure

```text
pickleball-matcher/
├── apps/
│   ├── web/                     # Existing Next.js 16 app (Netlify prod + Cloudflare preview)
│   │   ├── src/app/
│   │   │   ├── api/v1/          # Versioned mobile JSON API
│   │   │   ├── actions/         # Existing Server Actions (same domain services as api/v1)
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
│   ├── core/                    # Pure TS domain, matchmaking, rating/synergy,
│   │                            # Zod validation schemas, StorageAdapter interface
│   ├── api-client/              # Typed fetch client + DTOs shared across clients
│   └── design-tokens/           # Shared Relly neobrutalist palette, typography, radii, shadows
├── docs/
├── package.json                 # Workspace root scripts
└── pnpm-workspace.yaml
```

### Branching Workflow
- **Umbrella integration branch:** `202-react-native-migration` (branched from `development`).
- **Section branches:** Each phase/section is built on its own branch cut from `202-react-native-migration` (e.g. `351-pnpm-apps-web`, `351-extract-shared-packages`, `352-mobile-auth-api-v1`, `353-expo-mvp`, `354-feature-parity`) and merged back into `202-react-native-migration` once verified.

---

## 3. Phased Rollout Plan

### Phase 0 (`#351`): Monorepo Restructure & Shared Packages
**Goal:** Move web to `apps/web` under `pnpm` workspaces and extract `packages/core` and `packages/design-tokens` with zero user-facing changes.

- **Section 0A — Workspace & `apps/web` Move:**
  - Configure `pnpm-workspace.yaml`, root `package.json`, and `packageManager` pin.
  - Update `scripts/check-package-age.mjs` to parse `pnpm-lock.yaml` so the 7-day release-age gate stays active in CI.
  - Move existing Next.js app into `apps/web/`.
  - Update `netlify.toml`, `wrangler.jsonc`, `.github/workflows/ci.yml`, and `.github/workflows/deploy-cloudflare.yml`.
- **Section 0B — Shared Packages Extraction:**
  - Extract pure TS modules into `packages/core` (zero React / zero Node server imports) and wrap browser-storage helpers behind a `StorageAdapter` interface (`localStorage` on web, MMKV/AsyncStorage on mobile).
  - Extract canonical tokens from `DESIGN.md` into `packages/design-tokens`.
- **Exit Criteria:** `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm test:simulation`, `pnpm test:integration`, `pnpm check:packages`, Netlify build, and Cloudflare Worker build all pass.

---

### Phase 1 (`#352`): Mobile Auth & Versioned JSON API (`/api/v1`)
**Goal:** Expose a thin, authenticated HTTP API over existing domain services + App Store auth compliance.

1. **Dual-Mode Auth (Cookie + Bearer JWT):**
   - Extend `getActivePlayerAccountId()` / API auth helper to accept `Authorization: Bearer <jwt>` alongside `player_session` cookie (reusing HS256 JWT minting/verification in `src/lib/auth/player-session.ts`).
   - Add `/api/v1/auth/*` routes: `login`, `signup`, `verify-email`, `forgot-password`, `reset-password`, `refresh`, `me`, `oauth/google`.
   - Add **Sign in with Apple** (`POST /api/v1/auth/oauth/apple` + DB migration for `apple_sub`, required by Apple Guideline 4.8).
   - Add **In-App Account Deletion** (`DELETE /api/v1/auth/account`, required by Apple Guideline 5.1.1(v) & Google Play).
2. **Core MVP API (`/api/v1/*`):**
   - Thin Route Handlers validating with `packages/core` Zod schemas, checking `can(access, action)`, and calling existing domain services.
   - Standard JSON envelope (`{ ok: true, data }` / `{ ok: false, error, code, field? }`) mapped from `DomainError`.
   - Groups & Roster, Structured Sessions, Open Play Sessions, Bearer-enabled `live-stamp` & `open-play-sync`, Temporary Session save, and Profile.
   - Keep rating DTOs extensible for upcoming singles/doubles ratings (`#343`).
3. **`packages/api-client`:**
   - Typed fetch client with Bearer header injection, `401` refresh hook, and idempotency keys.
- **Exit Criteria:** Integration tests cover `/api/v1/*` auth, permissions, account deletion, and full structured + Open Play session lifecycles.

---

### Phase 2 (`#353`): Expo App Foundation & Court-Side MVP (v1.0)
**Goal:** Ship a fast, polished iOS & Android v1.0 focused on what players do at the courts.

1. **Expo App Shell (`apps/mobile`):**
   - Expo SDK (latest stable, packages ≥ 7 days old), TypeScript, Expo Router, TanStack Query, Reanimated + Gesture Handler, `expo-secure-store`, MMKV/AsyncStorage, `@gorhom/bottom-sheet`, `lottie-react-native`, `expo-haptics`, `expo-font`.
   - Relly neobrutalist RN primitives (`Button`, `Card`, `Text`, `BackButton`, `SegmentedTabs`, `BottomSheet`) driven by `packages/design-tokens`.
   - Universal Links (`/.well-known/apple-app-site-association`) & App Links (`/.well-known/assetlinks.json`).
2. **v1.0 MVP Screens:**
   - **Auth:** Login, Sign Up, Email OTP, Google Sign-In, Sign in with Apple (iOS), Forgot/Reset Password.
   - **Home Tab:** Your Groups, recent groups, quick-start Temporary Session.
   - **Group Dashboard:** Active session banner, Leaderboard, Past Sessions, Roster, Share/QR join modal, Start Session (Structured & Open Play).
   - **Live Session (Structured & Open Play):** Court cards, first-serve & stay-together indicators, one-handed score entry with local draft persistence, round controls, mid-session check-in/guest add, `AppState`-aware live polling.
   - **Temporary Session (Offline-First):** 100% local via `packages/core` matchmaking + "Save as Group" when online.
   - **Profile Tab:** Rating & stats summary, avatar picker, privacy toggle, account deletion, sign out.
- **Exit Criteria:** Internal TestFlight (iOS) & Play Store Internal Testing (Android) builds validated on real devices at the courts.

---

### Phase 3 (`#354`): Feature Parity & Native-Only Enhancements (v1.1+)
**Goal:** Bring remaining web surfaces to mobile and add native-only capabilities.

- **Secondary Surfaces:** Court Polls (`#215`), Training Hub (`#348`/`#350`), Tournaments, Relly Yearly Recap + native image share card (`react-native-view-shot` + `expo-sharing`), Group Admin (organizers, permissions, guest linking/merging, bulk import), Player Discovery.
- **Native Enhancements:** Offline score mutation queue (`NetInfo` + TanStack Query persistence), Expo Push notifications (`expo-notifications`), Keep-Awake mode (`expo-keep-awake`), and future iOS Live Activities.

---

## 4. iOS vs. Android Platform Differences

~90–95% of the Expo codebase is shared across iOS and Android. Key platform differences:

| Area | iOS | Android | Notes |
| :--- | :--- | :--- | :--- |
| **Sign-In** | Apple (required) + Google + Email | Google + Email | Render Apple Sign-In via `Platform.OS === "ios"`. Separate Google OAuth client IDs. |
| **Neobrutalist Shadows** | `boxShadow` / `shadowOffset` | `boxShadow` (RN New Arch) or offset `<View>` | Avoid Android `elevation` (soft Material blur). Interactive elements only. |
| **Back Navigation** | Swipe-from-edge | Hardware/gesture Back button | Intercept Android back in bottom sheets and active score drafts. |
| **Keyboard & Safe Areas** | Notch / Dynamic Island / Home Indicator | Status bar + nav bar + `softwareKeyboardLayoutMode` | Handled at app shell via `react-native-safe-area-context` & `react-native-keyboard-controller`. |
| **Custom Fonts** | Resolves `fontWeight` on base family | Requires explicit weight-mapped font names | Map weights once inside the shared `Text` primitive. |
| **Deep Links** | Universal Links | App Links | Both hosted in `apps/web/public/.well-known/`. |
| **Push Notifications** | APNs | FCM | Unified JS API via `expo-notifications`; credentials managed in EAS. |
| **Store Accounts** | Apple Developer (\$99/yr) | Google Play Console (\$25 one-time) | New personal Play accounts require 14-day closed test with 12 testers. |

---

## 5. Mobile Testing & App Store Submission Checklist

### Apple App Store Review
- [ ] Working Demo Account & review notes in App Store Connect
- [ ] Sign in with Apple (Guideline 4.8)
- [ ] In-App Account Deletion (Guideline 5.1.1(v))
- [ ] Zero crashes, dead buttons, or placeholder screens (Guideline 2.1)
- [ ] Native UI, haptics, bottom sheets, offline Temporary Sessions (Guideline 4.2)
- [ ] Tested on small (iPhone SE) to large (Pro Max) screens, Dynamic Type, and iPad compatibility mode
- [ ] IPv6-only network & offline resilience
- [ ] Privacy Policy URL, App Privacy labels, `Info.plist` permission strings

### QA Testing Pyramid
1. **Shared Domain & Algorithm Tests:** Vitest unit & simulation tests on `packages/core`.
2. **API Integration Tests:** Vitest integration tests on `/api/v1/*`.
3. **Mobile E2E Smoke Tests (Maestro):** YAML flows on iOS Simulator / Android Emulator.
4. **Real-Device Court Testing:** Sunlight legibility, flaky cellular handoffs, one-handed score entry, background/resume sync recovery.
