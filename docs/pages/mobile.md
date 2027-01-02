# Mobile app

The Expo app opens on Welcome when signed out, with Sign In and Create an Account. Signed-in players move between Home, Groups, Players, Training and Profile with the bottom tabs. The active tab has a lime icon. Screens opened from a tab, such as a group or a session, cover the tabs and have a back button.

Each screen follows its PWA page, so the other pages in this folder describe both. Differences are listed in the [comparison pages](../mobile-parity/README.md).

Mobile text uses Plus Jakarta Sans for body text and the wordmark, Barlow Condensed for page headings, and JetBrains Mono for monospaced text. Buttons and form labels use the same font families as the rest of the app.

Scores entered without a connection are kept on the phone and sent later; see [sessions.md](sessions.md#without-a-connection-in-the-mobile-app). [Quick Session](quick-session.md) needs no account or connection.

Poll alerts are turned on per phone in Profile settings, a group's bell, or a poll's menu. See [polls.md](polls.md#in-the-mobile-app).

**Settings › Account** changes the recovery email and the password. An account made with Google or Apple can set its first password there. Changing the password signs out every other device.

Account recovery, email verification and social sign-in are described in [auth.md](auth.md#mobile-app).

## Google sign-in

**Continue with Google** uses `@react-native-google-signin/google-signin`. It is hidden until its client ids are set, and always hidden in Expo Go, which has no Google module.

The app sends Google's ID token to `POST /api/v1/auth/oauth/google`. The server checks its signature, that Google issued it, and that it is addressed to one of the server's client ids.

1. In one Google Cloud project, create three OAuth client ids:
   - **Web application:** the id Android tokens are addressed to.
   - **iOS:** bundle id `com.relly.pickleball`.
   - **Android:** package `com.relly.pickleball`, with the SHA-1 of each signing key (EAS and Play). No setting holds this id, but sign-in fails without it.
2. Set the variables below.
3. Make a new native build. The iOS id also sets the address Google returns to, so an update over the air is not enough.

| Variable | Where | Value |
|---|---|---|
| `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` | App build | Web client id; shows the button on Android |
| `EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID` | App build | iOS client id; shows the button on iOS |
| `GOOGLE_CLIENT_ID` | Server | The same web client id |
| `GOOGLE_IOS_CLIENT_ID` | Server | The same iOS client id |

Client ids are not secret, but keep them in the build and hosting settings, not in the repo.
