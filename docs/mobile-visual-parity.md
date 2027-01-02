# Mobile visual parity tracker (`#353`, `#354`)

How closely each screen of the Expo app (`apps/mobile`) matches the PWA (`apps/web`), and how it was checked. The steps to follow are in [AGENTS.md, section 5](../AGENTS.md#5-mobile-app-migration-pwa-to-react-native); the tool is described in [scripts/parity](../scripts/parity/README.md).

## Screens

"Browser" means the pair was compared in a browser build of the mobile app at 390×844 on 2027-01-02. "Simulator" means an earlier look on an iPhone 17 simulator, before the state-by-state comparisons. **No screen has been checked on a real phone.**

| Screen | Web route | Mobile route in `apps/mobile/app` | Checked | Details |
| :--- | :--- | :--- | :--- | :--- |
| Welcome, sign in, sign up | `/`, `/player-login`, `/player-signup` | `(auth)/` | Simulator, first view | Not compared state by state |
| Account recovery, email, Google | `/forgot-password`, `/reset-password`, `/verify-email` | Same names | Browser | [account.md](mobile-parity/account.md) |
| Home | `/` | `(tabs)/index.tsx` | Browser | [recap-and-home.md](mobile-parity/recap-and-home.md) |
| Yearly recap | `/recap` | `(tabs)/recap.tsx` | Browser | [recap-and-home.md](mobile-parity/recap-and-home.md) |
| Groups, group dashboard, invite | `/players/groups`, `/g/[groupId]` | `(tabs)/groups.tsx`, `g/[groupId]/` | Browser | [groups-and-polls.md](mobile-parity/groups-and-polls.md) |
| Polls | `/g/[groupId]/polls/` | `g/[groupId]/polls/` | Browser | [groups-and-polls.md](mobile-parity/groups-and-polls.md) |
| Guest profile and claiming | `/guests/[shareToken]` | `guests/[shareToken]/` | Browser | [groups-and-polls.md](mobile-parity/groups-and-polls.md) |
| Start Session, live session | `/g/[groupId]/sessions/` | `g/[groupId]/sessions/` | Browser | [live-session.md](mobile-parity/live-session.md) |
| Open play, session summaries | `/g/[groupId]/sessions/[sessionId]` | `g/[groupId]/sessions/[sessionId].tsx` | Browser | [open-play.md](mobile-parity/open-play.md) |
| Tournaments | `/g/[groupId]/tournaments/` | `g/[groupId]/tournaments/` | Browser | [tournaments.md](mobile-parity/tournaments.md) |
| Push alert settings | Settings, group bell, poll menu | Same places | Browser | [push.md](mobile-parity/push.md) |
| Players, player profile, Profile | `/players/find`, `/players/[username]`, `/players` | `(tabs)/players.tsx`, `players/`, `(tabs)/profile.tsx` | Simulator, first view | Not compared state by state |
| Training | `/training` | `(tabs)/training.tsx` | Simulator, first view | Not compared state by state |

## Differences across screens

- **Bottom tabs:** the PWA keeps its tab bar on inner screens. Mobile shows it on the five main tabs only.
- **Dialogs:** the PWA blurs the page behind a dialog. Mobile dims it.
- **Shadows:** mobile leaves the drop shadow off boxes that can't be tapped, as `AGENTS.md` asks. Some PWA boxes still have one.

Differences on a single screen are listed in its page.

## Scroll headers

A compact header slides in once the page's own header has scrolled fully off the top, as `MobileScrollHeader` does on web. Tapping its title scrolls back to the top.

- Wrap the page's own header in `PageHeader`, as a direct child of `Screen`, and pass `scrollHeader` to `Screen`. Screens with their own `ScrollView` use `useScrollHeader()`.
- Never guess the scroll distance. It is measured from the wrapped header, so it follows long names and larger text.
- If something above the page's own header can appear later, such as Home's Live Now card, put both inside the measured view. Moving the header without resizing it may not trigger a new measurement.

Sign in, sign up, joining a group and Quick Play have no scroll header in either app. The player profile's was not compared side by side.

## Critical React Native / NativeWind v4 Rules (Verified on iOS Simulator)
- **Never use `Pressable style={({ pressed }) => [...]}`:** Under NativeWind v4 (`react-native-css-interop`) on React Native 0.88 Fabric, function styles on `Pressable` silently drop borders, backgrounds, shadows, and flex layout. Always use render-prop children (`<Pressable>{({ pressed }) => <View style={[...]}>...</View>}</Pressable>`).
- **Never combine `fontWeight` with Google Font face names on iOS:** `RellyText` strips `fontWeight` because iOS silently falls back to San Francisco when `fontWeight` is passed alongside `PlusJakartaSans_800ExtraBold` / `BarlowCondensed_900Black`.
- **Never pass `transform: undefined`:** Always pass `[{ translateX: 0 }, { translateY: 0 }]` on Fabric.
