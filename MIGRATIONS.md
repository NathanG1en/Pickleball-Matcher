# Mobile migration: PWA to React Native

Where the move from the Relly PWA to an iOS and Android app stands, and what is left. For database migrations, see `apps/web/migrations/`.

**State as of 2027-01-02** on `202-react-native-migration`. Update this file when a gap closes or a phase changes.

- **Working rules for agents:** [AGENTS.md, section 5](AGENTS.md#5-mobile-app-migration-pwa-to-react-native)
- **Screenshots of both apps, side by side:** [docs/mobile-parity](docs/mobile-parity/README.md)
- **Status of each screen:** [docs/mobile-visual-parity.md](docs/mobile-visual-parity.md)
- **Full plan and store checklist:** [docs/react-native-migration-plan.md](docs/react-native-migration-plan.md)

## Approach

The PWA stays live and is the reference for how the mobile app looks and behaves. Both use the same Next.js backend, domain services and Neon database.

| Path | What it holds |
| :--- | :--- |
| `apps/web` | The Next.js PWA, moved from the repo root |
| `apps/web/src/app/api/v1` | JSON API for the mobile app, over the existing domain services |
| `apps/mobile` | Expo SDK 58 app: Expo Router, NativeWind, TanStack Query |
| `packages/core` | Shared matchmaking, domain types and validation, with no React or server code |
| `packages/api-client` | Typed client for `/api/v1` |
| `packages/design-tokens` | Shared colors, borders, radii and fonts |
| `scripts/parity` | Runs both apps on made-up data and saves side-by-side screenshots |

## Branches

`202-react-native-migration` is the umbrella branch, cut from `development`. Each piece of work gets its own branch from it and merges back through a pull request. None of this is in `development` or `main` yet.

## Progress

| Phase | Built | Still open |
| :--- | :--- | :--- |
| 0: Monorepo (#351) | pnpm workspace, `apps/web` move, shared packages, CI and deploy config | Merge to `development` |
| 1: API (#352) | Sign-in, account recovery, email verification, Apple and Google endpoints, groups, sessions, open play, tournaments, polls, push | None known |
| 2: Core app (#353) | Every main screen, with account recovery, live session, open play and summaries compared with the PWA | Real-device testing, TestFlight and Play builds |
| 3: Parity (#354) | Tournaments, recap, polls, guest claiming, push alerts, password settings, court drawings | The gaps below |

## Known gaps

**Still to build or compare**
- **Offline scores:** scores entered offline stay as drafts and are not sent on reconnect. In progress on `354-offline-scores-and-quick-play`.
- **Quick Play:** the screen exists but nothing links to it. Same branch.
- **Profile, Players, player profiles and Training** have not been compared state by state.
- **Drill pages:** the PWA has a page for each training drill (`/training/drills/[challengeId]`). Mobile has none.
- **Bottom tabs:** the PWA keeps its tab bar on inner screens such as a group or session. Mobile shows it on the five main tabs only.

**Needs the owner's accounts**

| What | Where it goes | Until then |
| :--- | :--- | :--- |
| Apple Team ID | `apps/web/public/.well-known/apple-app-site-association` | Links do not open the iOS app |
| Android signing fingerprint | `apps/web/public/.well-known/assetlinks.json` | Links do not open the Android app |
| Google client ids | Build and server settings, see [mobile.md](docs/pages/mobile.md#google-sign-in) | The Google button stays hidden |
| Expo project, APNs key, Firebase file | See [mobile-push-alerts.md](docs/mobile-push-alerts.md) | No push alert reaches a phone |

**Not tested on a phone**

The screenshots come from a browser build of the mobile app. Keyboards, native fonts, safe areas, haptics, share sheets, sign-in prompts, push alerts and the scroll headers still need an iPhone and an Android phone.

## Finishing the migration

1. Close the gaps under "Still to build or compare".
2. Bring `development` into the umbrella branch, run all CI checks, and check a Netlify preview, because the web app's location and package manager both change.
3. Merge to `development`.
4. Add the owner's account settings, then test on real iOS and Android devices.
5. Make the TestFlight and Play builds.
