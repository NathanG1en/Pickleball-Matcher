# Mobile migration: PWA to React Native

Where the move from the Relly PWA to an iOS and Android app stands, and what is left. For database migrations, see `apps/web/migrations/`.

**State as of 2027-01-01**, read from `353-finish-scroll-headers`. Update this file when a gap closes or a phase changes.

- **Working rules for agents:** [AGENTS.md, section 5](AGENTS.md#5-mobile-app-migration-pwa-to-react-native)
- **Full plan and store checklist:** [docs/react-native-migration-plan.md](docs/react-native-migration-plan.md)
- **Status of each screen:** [docs/mobile-visual-parity.md](docs/mobile-visual-parity.md)

## Approach

The PWA stays live and is the reference for how the mobile app looks and behaves. Both use the same Next.js backend, domain services and Neon database. The mobile work adds no database migrations.

| Path | What it holds |
| :--- | :--- |
| `apps/web` | The Next.js PWA, moved from the repo root |
| `apps/web/src/app/api/v1` | JSON API for the mobile app, over the existing domain services |
| `apps/mobile` | Expo SDK 58 app: Expo Router, NativeWind, TanStack Query |
| `packages/core` | Shared matchmaking, domain types and validation, with no React or server code |
| `packages/api-client` | Typed client for `/api/v1` |
| `packages/design-tokens` | Shared colours, borders, radii and fonts |

## Branches

`202-react-native-migration` is the umbrella branch, cut from `development`. Each piece of work gets its own branch from it and merges back. None of this is in `development` or `main` yet.

`353-finish-scroll-headers` is the one branch not yet merged into the umbrella. It builds on `353-parity-responsive-headers` and finishes the headers that appear on scroll.

## Progress

| Phase | Built | Still open |
| :--- | :--- | :--- |
| 0: Monorepo (#351) | pnpm workspace, `apps/web` move, shared packages, CI and deploy config | Merge to `development` |
| 1: API (#352) | Bearer token sign-in, account deletion, Apple and Google endpoints, groups, sessions, open play, profile | Email verification and password reset endpoints |
| 2: Core app (#353) | Sign in, signup, home, groups, group dashboard, start session, live session, open play, profile | Gaps below, real-device testing, TestFlight and Play builds |
| 3: Parity (#354) | Polls, training, player search and profiles, roster import, keep-awake | Gaps below |

## Known gaps

Found by reading the code. They have not been reproduced on a device.

**Features that look finished but are not**
- **Offline scores:** nothing calls `enqueueScoreSubmission`, so scores entered offline stay as drafts and are not sent on reconnect. The client also sends an `X-Idempotency-Key` header that no `/api/v1` route reads.
- **Push notifications:** the app gets an Expo push token but never sends it to the server, so no alert can arrive. The poll notification switches only change local state.
- **Quick Play:** `quick-session.tsx` exists, but its tab is hidden and nothing links to it. `offline-quick-play.yaml` still expects to tap it.

**Missing from mobile**
- Google sign-in button (the endpoint exists), email verification and password reset
- Tournament creation and detail screens, and the yearly recap
- Guest profile claiming
- Leaving an open play session, and the smaller differences listed in the [parity tracker](docs/mobile-visual-parity.md#known-gaps-below-the-header)

**Before a store build**
- `apple-app-site-association` has a placeholder team ID and `assetlinks.json` a placeholder fingerprint, so links will not open the app.

**Tests and docs**
- `pnpm lint` and `pnpm audit:ui` do not cover `apps/mobile`. Only `pnpm typecheck` does.
- `docs/pages/mobile.md` describes the old four tabs.
- Scroll headers were compared in a browser build only, not on a device or simulator.
- `capture-mobile-parity-refs.mjs` covers sign-in and the five tabs by default. Pass other screens with `PARITY_ROUTES`.
- The Groups and Players references were removed because they showed real groups and players. Recapture them with made-up data.
- Three group references are the same image: `10-group-dashboard`, `12-group-sessions` and `13-group-tournaments`. Recapture the last two before comparing against them.

## Finishing the migration

1. Merge the scroll headers after checking them on a device.
2. Close the gaps above, starting with offline scores.
3. Compare every screen with the PWA again, including its behaviour, using the steps in `AGENTS.md`.
4. Bring `development` into the umbrella branch, run all CI checks, and check a Netlify preview, because the web app's location and package manager both change.
5. Merge to `development`, then test on real iOS and Android devices before the store builds.
