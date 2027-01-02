# Mobile Visual Parity Tracker (`#353`)

Tracks 1:1 visual parity between the Relly mobile PWA (`apps/web` at `390×844` iPhone viewport) and the React Native Expo app (`apps/mobile`).

## Workflow (Per Screen)
The PWA is the reference. Open it and look at what it does before changing the mobile screen, then check the mobile screen against those captures.

1. **Capture the PWA:** `apps/web/scripts/capture-mobile-parity-refs.mjs` renders the PWA at `390×844` into `output/mobile-parity/web/` under the folder you run it from (the committed references are in `apps/web/output/mobile-parity/web/`). It saves each screen at rest and scrolled, and prints when the scroll header appears and what it says. Add screens that need an id with `PARITY_ROUTES`. Use a test account and test database: the PNGs are committed to a public repo.
2. **Capture the behavior too:** Take a PWA screenshot of every state the screen can be in, not just the first view: scrolled, each step or tab, menus open, empty, and disabled. Note what triggers each change.
3. **Port 1:1:** Read the full web page, its child components and the captures, and mirror layout, sections, NativeWind tokens, typography, icons, and mascot in `apps/mobile`.
4. **Capture mobile and compare:** Repeat the same steps in the mobile app, with the same account and data. Open each route in Expo Go on the booted iOS Simulator (`xcrun simctl openurl booted exp://127.0.0.1:8081/--/<route>`), capture via `xcrun simctl io booted screenshot output/mobile-parity/mobile/<name>.png`, and inspect both PNGs side by side until the differences are gone.
5. **Record it:** Update the tables below, including known gaps and how the screen was checked. Only write "Verified on iPhone" for a simulator or device check.
6. **Merge:** Commit on a per-screen section branch and merge `--no-ff` into `202-react-native-migration`.

## Scroll Headers
A compact header slides in once the page's own header has scrolled fully off the top, as `MobileScrollHeader` does on web. Tapping its title scrolls back to the top.

- Wrap the page's own header in `PageHeader`, as a direct child of `Screen`, and pass `scrollHeader` to `Screen`. Screens with their own `ScrollView` use `useScrollHeader()`.
- Never guess the scroll distance. It is measured from the wrapped header, so it follows long names and larger text.
- If something above the page's own header can appear later, such as Home's Live Now card, put both inside the measured view. Moving the header without resizing it may not trigger a new measurement.

Compared with the PWA in a browser build of the mobile app on 2027-01-01. **Not yet checked on an iPhone or simulator.**

| Screen | Header | Matches PWA |
| :--- | :--- | :--- |
| Home, Groups, Players, Training, Profile, Group | Title plus the page's main action or search | Yes |
| Start Session, steps 1–3 | New Session, Start Matchmaking, Stay Together, with the step count | Yes |
| Live session | Round number, settings, menu | Yes |
| Open Play | Title, menu | No: mobile has no Leave action |
| Session summary | Title, menu | Yes |
| New poll, Poll | Title; Open, Closed or Confirmed on a poll | Yes |
| Discover players | Back, title | Mobile-only route for `/players/find` |
| Player profile | Name and rating | Not compared side by side |
| Sign in, Sign up, Join group, Quick play | None | Yes: the PWA has none |

### Known gaps below the header
- **Home:** no court polls card and no yearly recap invitation.
- **Start Session:** the PWA keeps the continue button in a bar at the bottom, sets a size for each court, can add a player during attendance, and picks pairs from two menus.
- **Live session:** the PWA keeps round progress in a bottom bar and has per-court Win and Cancel buttons.
- **Open Play:** no Leave action, Rotate button, or remove button on checked-in players.
- **Session summary:** the PWA also shows your time there and rating change. The player count differs for the same session (PWA 8, mobile 6).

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
| **Live Session & Open Play** | `/g/[groupId]/sessions/[sessionId]` | `app/g/[groupId]/sessions/[sessionId].tsx` | Headers compared in a browser; see known gaps | `353-mobile-parity-live-session` |
