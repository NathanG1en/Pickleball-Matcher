# Mobile Visual Parity Tracker (`#353`)

Tracks 1:1 visual parity between the Relly mobile PWA (`apps/web` at `390×844` iPhone viewport) and the React Native Expo app (`apps/mobile`).

## Workflow (Per Screen)
1. **Capture Reference PNG:** `apps/web/scripts/capture-mobile-parity-refs.mjs` renders the mobile PWA at `390×844` into `output/mobile-parity/web/`.
2. **Port 1:1:** Read the full web page + child components + reference PNG, and mirror layout, sections, NativeWind tokens, typography, icons, and mascot in `apps/mobile`.
3. **Capture Mobile PNG & Diff:** Capture the matching screen from iOS Simulator (`xcrun simctl io booted screenshot`) into `output/mobile-parity/mobile/` and inspect both PNGs side-by-side until visual differences are eliminated.
4. **Merge:** Commit on a per-screen section branch and merge `--no-ff` into `202-react-native-migration`.

## Screen Parity Status

| Screen | Web Route | Mobile Route | Status | Section Branch |
| :--- | :--- | :--- | :--- | :--- |
| **Bottom Nav (5 tabs)** | `ResponsiveNavigation` | `app/(tabs)/_layout.tsx` | Ported (Ready for Simulator Diff) | `353-parity-nav-home` |
| **Home** | `/` | `app/(tabs)/index.tsx` | Ported (Ready for Simulator Diff) | `353-parity-nav-home` |
| **Groups Directory** | `/players/groups` | `app/(tabs)/groups.tsx` | Pending | `353-parity-groups-directory` |
| **Group Dashboard** | `/g/[groupId]` | `app/g/[groupId]/index.tsx` | Pending | `353-parity-group-dashboard` |
| **Live Session & Open Play** | `/g/[groupId]/sessions/[sessionId]` | `app/g/[groupId]/sessions/[sessionId].tsx` | Pending | `353-parity-live-session` |
| **Training Hub** | `/training` | `app/(tabs)/training.tsx` | Pending | `353-parity-training` |
| **Players Directory** | `/players/find` | `app/(tabs)/players.tsx` | Pending | `353-parity-players-profile` |
| **Profile** | `/players` | `app/(tabs)/profile.tsx` | Pending | `353-parity-players-profile` |
| **Auth (Login / Signup)** | `/player-login`, `/player-signup` | `app/(auth)/login.tsx`, `signup.tsx` | Pending | `353-parity-auth` |
