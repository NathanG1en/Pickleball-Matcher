# Mobile Visual Parity Tracker (`#353`)

Tracks 1:1 visual parity between the Relly mobile PWA (`apps/web` at `390×844` iPhone viewport) and the React Native Expo app (`apps/mobile`).

## Workflow (Per Screen)
1. **Capture Reference PNG:** `apps/web/scripts/capture-mobile-parity-refs.mjs` renders the mobile PWA at `390×844` into `apps/web/output/mobile-parity/web/`.
2. **Port 1:1:** Read the full web page + child components + reference PNG, and mirror layout, sections, NativeWind tokens, typography, icons, and mascot in `apps/mobile`.
3. **Capture Mobile PNG & Diff:** Open each route in Expo Go on the booted iOS Simulator (`xcrun simctl openurl booted exp://127.0.0.1:8081/--/<route>`), capture via `xcrun simctl io booted screenshot output/mobile-parity/mobile/<name>.png`, and inspect both PNGs side-by-side until visual differences are eliminated.
4. **Merge:** Commit on a per-screen section branch and merge `--no-ff` into `202-react-native-migration`.

## Critical React Native / NativeWind v4 Rules (Verified on iOS Simulator)
- **Never use `Pressable style={({ pressed }) => [...]}`:** Under NativeWind v4 (`react-native-css-interop`) on React Native 0.88 Fabric, function styles on `Pressable` silently drop borders, backgrounds, shadows, and flex layout. Always use render-prop children (`<Pressable>{({ pressed }) => <View style={[...]}>...</View>}</Pressable>`).
- **Never combine `fontWeight` with Google Font face names on iOS:** `RellyText` strips `fontWeight` because iOS silently falls back to San Francisco when `fontWeight` is passed alongside `PlusJakartaSans_800ExtraBold` / `BarlowCondensed_900Black`.
- **Never pass `transform: undefined`:** Always pass `[{ translateX: 0 }, { translateY: 0 }]` on Fabric.

## Screen Parity Status

| Screen | Web Route | Mobile Route | Status | Section Branch |
| :--- | :--- | :--- | :--- | :--- |
| **Welcome (Signed-Out)** | `/` (signed out) | `app/(auth)/welcome.tsx` | Verified 1:1 on iPhone 17 Sim | `353-parity-auth-pixels` |
| **Auth (Login / Signup)** | `/player-login`, `/player-signup` | `app/(auth)/login.tsx`, `signup.tsx` | Verified 1:1 on iPhone 17 Sim | `353-parity-auth-pixels` |
| **Bottom Nav (5 tabs)** | `ResponsiveNavigation` | `app/(tabs)/_layout.tsx` | Verified 1:1 on iPhone 17 Sim | `353-parity-tabs-nav-and-cards` |
| **Home** | `/` | `app/(tabs)/index.tsx` | Verified 1:1 on iPhone 17 Sim | `353-parity-tabs-nav-and-cards` |
| **Groups Directory** | `/players/groups` | `app/(tabs)/groups.tsx` | Verified 1:1 on iPhone 17 Sim | `353-parity-tabs-nav-and-cards` |
| **Players Directory** | `/players/find` | `app/(tabs)/players.tsx` | Verified 1:1 on iPhone 17 Sim | `353-parity-tabs-nav-and-cards` |
| **Training Hub** | `/training` | `app/(tabs)/training.tsx` | Verified 1:1 on iPhone 17 Sim | `353-parity-tabs-nav-and-cards` |
| **Profile (Overview/Activity/Insights/Matchups)** | `/players` | `app/(tabs)/profile.tsx` | Verified 1:1 on iPhone 17 Sim | `353-parity-profile-tabs` |
| **Group Dashboard (Roster/Activity/Polls/Leaderboard)** | `/g/[groupId]` | `app/g/[groupId]/index.tsx` | Verified 1:1 on iPhone 17 Sim | `353-parity-group-dashboard` |
| **Start Session (3-Step Wizard)** | `/g/[groupId]/sessions/new` | `app/g/[groupId]/sessions/new.tsx` | Verified 1:1 on iPhone 17 Sim | `353-parity-live-session` |
| **Live Session & Open Play** | `/g/[groupId]/sessions/[sessionId]` | `app/g/[groupId]/sessions/[sessionId].tsx` | Ported; ready for live-round diff | `353-mobile-parity-live-session` |
