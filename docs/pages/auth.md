# Authentication, Email Verification & Recovery — `/player-login`, `/player-signup`, `/forgot-password`, `/reset-password`, `/verify-email`

The authentication and account recovery system uses **Neon Auth** (with built-in email delivery via Neon's transactional mailer `auth@mail.myneon.app`) for headless authentication, OTP verification, password resets, and social OAuth, backed by PostgreSQL for player profiles and game sessions.

## Overview & Routing

On Sign Up, **Continue with Google** appears above the regular registration form, separated by **or**.

Sign In and Sign Up have a **Back** button above the form that returns to Home.

- **Sign In (`/player-login`)**: The navigation header is hidden on this page to eliminate distraction and prevent header height from causing vertical scroll overflow. The card is centred vertically and horizontally across the full viewport. When the card fits fully within the viewport, page scrolling is prevented so the interface stays steady and centered; screens too short for the card (such as a phone in landscape) allow natural scrolling to reach all fields. Offers a native credentials form accepting `username` or `email` and `password`, along with social authentication options. Includes a "Forgot password?" link directing to `/forgot-password`, preserving the return path (`?next=...`).
- **Sign Up (`/player-signup`)**: Native player registration capturing required `username`, display `name`, `gender`, `password` (minimum 10 characters) with password confirmation, and starting skill level via the compact rating slider (each marked with a red `*`), plus an optional `Recovery Email` (`you@example.com` placeholder, with a note that it is not required but lets you recover your account if you forget your password). Submitting without any required field highlights all missing required inputs in red with inline error messages. All input fields maintain at least a 16 px font size to prevent auto-zooming on iPhone. When an email is provided, automatically triggers email verification via Neon Auth.
- **Forgot Password (`/forgot-password`)**: Uses the same full-screen canvas layout as Sign In and Sign Up, with hidden site navigation, a top-left **Back** button returning to `/player-login`, and a centered heading and form directly on the canvas. Accepts username or email and dispatches a 6-digit password recovery OTP via Neon Auth. In local development, displays a local reset shortcut link. Upon request, shows a full-width **Enter Reset Code** button linking to `/reset-password` (carrying `?email=...` when an email was entered).
- **Reset Password (`/reset-password`)**: Uses the same full-screen canvas layout as Sign In and Sign Up, with hidden site navigation and a top-left **Back** button returning to `/player-login`. Renders the 6-digit tappable code boxes (when no `?token=` link is present), optional email input (when `?email=` is omitted), and **New Password** / **Confirm New Password** fields (each with a visibility toggle) directly on the canvas. Includes a **Need a new code? Request one** footer link back to `/forgot-password`.
- **Verify Email (`/verify-email`)**: The card is centred in the space under the navigation (and above the phone tab bar). The page doesn't scroll, so the code boxes can't be scrolled away; only a screen too short for the card, like a phone in landscape, scrolls just enough to reach it. It's one card with the **Verify Email** heading and a single line saying where the code went ("We sent a 6-digit code to <email>"). With no `?email=`, the line asks for the code from the verification email, and an Email Address field appears.
  - **Code boxes:** six boxes, one per digit. Tap any box, or use ← → (Home/End), to choose where to type. Typing replaces that box's digit and moves to the next box. Backspace clears the box, or, in an empty box, steps back and clears the one before. Clearing a middle box leaves a gap instead of sliding later digits over.
  - **Paste and autofill:** a pasted or autofilled code fills every box. Every box is marked as a one-time code, so the browser offers codes (iOS and macOS Safari can pull them from Messages and Mail) rather than saved email addresses. The focused box lifts and turns lime, and each digit pops in as it lands.
  - **Checking:** a code is checked as soon as it's complete, when the last box is typed, or when a whole code is pasted. Fixing a middle digit of an already complete code waits for **Verify Code**, so retyping doesn't resend it after every digit. The boxes bounce in a wave while it's checked. **Verify Code** works too. A wrong code shakes the boxes and shows an error. The digits stay, and focus returns to the first box, so retyping overwrites them from the start. A 6-digit `?token=` pre-fills the boxes; a long link token is ignored.
  - **Didn't get it? Send a new code:** shown only to a signed-in player. It sends a fresh code to their recovery email, clears the boxes and says "Fresh code on its way. Check your inbox."
  - **Leaving:** the × in the corner returns home. There's no separate link under the form.
  - **Success:** the card swaps to a bouncing celebrating **Relly** mascot, the heading **Email verified!**, one line ("<email> can now get you back into your account.") and a **Go to Profile →** button. No separate notification box.
  - **Motion:** all of it is skipped when the device asks for reduced motion.
- **Sending verification codes**: adding, changing or resending a recovery email asks Neon Auth for a code first, then signs the email up.
  - **Why this order:** with email verification required, Neon answers sign-up for an email it already knows with a generic success and sends nothing. Asking for a code first means changing an email and then changing it back, or resending to an email Neon already knows, still sends a code. A brand-new email gets its code from the sign-up instead, so there's exactly one email either way.
  - **When Neon refuses both requests:** the server logs "[Neon Auth] Couldn't send a verification code".
- **Finish your profile (`/player-signup/finish`)**: Shown once, after a first Google sign-in, before the account exists.
  - **Header:** "Signed in with Google as <email>", with a note that signing in with Google creates a new account if they already have a username-only account without an email (they can sign in with their username first and add the email in Settings instead).
  - **Required fields:** Username, Display name, Gender, and Starting skill level are marked with a red `*`.
  - **Username:** pre-filled from the part of the email before the @, with `_1`, `_2`… if it's taken.
  - **Display name:** pre-filled from Google.
  - **Gender:** **Male** / **Female** buttons with no default. Submitting without one says "Choose male or female."
  - **Starting skill level:** the same compact rating slider as sign-up.
  - **Let's play →:** creates the account with the Google email, already verified, and no password; signs the player in; then continues to `?next=` (default `/players/groups`). The email always comes from the signed cookie, never from the form.
  - **No pending Google sign-in:** visiting without one, or after it expires, returns to `/player-login` with "Your Google sign-in timed out. Please try again."
- **Recovery Email Banner (`RecoveryEmailBanner`)**: A short notice on `/` and `/players`. It's hidden once the recovery email is verified.
  - **Layout:** one compact strip. On desktop: an envelope icon tile, the title with the email under it, small links under that, and the main button on the right. On a phone, the links and the button share one row under the icon and text.
  - **Unverified email:**
    - **Text:** **Recovery email not verified** with the email under it, beside a yellow envelope-with-alert tile.
    - **Enter code →:** opens `/verify-email?email=<email>`.
    - **Resend code:** sends a fresh code and changes to "New code sent."
    - **Change email:** opens one email field with **Send code** and **Cancel**. Saving shows the banner again for the new address.
    - Errors show as one red line.
  - **No email yet:**
    - **Text:** **No recovery email** and "You don't have a way to recover your account if you forget your password." beside a yellow envelope-with-alert tile.
    - **Add email →:** opens the same email field.
    - **Not now:** hides the banner until the next visit.

## Mobile app

The Expo app has the same screens, on the same rules and limits. They call `/api/v1/auth`, which shares `AccountRecovery` (`src/lib/auth/account-recovery.ts`) with the PWA's server actions.

| Screen | Route in the app | Endpoint |
|---|---|---|
| Forgot Password | `/forgot-password` | `POST forgot-password` |
| Set New Password | `/reset-password?email=` or `?token=` | `POST reset-password` |
| Verify Email | `/verify-email?email=` | `POST verify-email`, `POST email/resend` |
| Recovery email card on Profile, and Settings › Account › Email | `/profile` | `PUT email`, `POST email/resend`, `POST verify-email` |
| Finish your profile | opened by a first Google or Apple sign-in | `POST oauth/google`, `POST oauth/apple` |

- **Links:** the three recovery routes open whether or not a player is signed in, also as `relly://reset-password?token=…`. Emails carry a 6-digit code, not a link, so no website address opens them in the app.
- **Code boxes:** one field behind the six boxes, so iOS and Android can fill in a code. Digits are typed and deleted from the end. After a wrong code, the next digit starts over.
- **Resetting while signed in:** every device is signed out except the one in use, which gets a new session.
- **Asking for a reset:** the answer never says whether the account exists, and never includes a reset link, even in development.
- **Opening the app offline:** a signed-in player stays signed in. Only the server rejecting the session signs them out.
- **Signing up with an email** sends its first code, as on the PWA.
- **Continue with Google:** shown on Sign In and Sign Up when a client id is set for the platform; see [mobile.md](mobile.md#google-sign-in).
  - **Returning player:** signed straight in.
  - **First-time player:** goes to **Finish your profile**. The account is created only on submit. If Google's token has expired by then (about an hour), a message asks them to start again.
  - **Unverified email on an existing account, or one Google hasn't confirmed:** refused with the same message as the PWA.
  - **Cancelled:** nothing changes.

## Authentication Architecture

### Neon Auth (`src/lib/auth/neon-auth.ts`)
- **Direct REST API Client**:
  - Connects headlessly to Neon Auth endpoints on `${NEON_AUTH_BASE_URL}` (`/sign-up/email`, `/email-otp/send-verification-otp`, `/email-otp/verify-email`, `/email-otp/reset-password`).
  - Active whenever `NEON_AUTH_BASE_URL` is configured in the environment.
- **Out-of-the-Box Email Delivery**:
  - Automatically dispatches 6-digit OTP verification codes and password reset codes to player inboxes via Neon's shared transactional email service (`auth@mail.myneon.app`).
  - Requires zero third-party email API keys (no Resend/SendGrid credentials required).
- **OTP Verification & Password Recovery**:
  - `/verify-email` verifies 6-digit codes via Neon Auth's `/email-otp/verify-email` and updates `player_accounts.email_verified = true`.
  - `/reset-password` resets credentials via Neon Auth's `/email-otp/reset-password` and updates the bcrypt password hash in `player_accounts`.
- **Continue with Google** (on `/player-login`):
  1. **Starting:** the button calls Neon Auth's client SDK (`signIn.social`). It posts to `/api/auth/sign-in/social`, which the `[...path]` route proxies to Neon Auth; Neon sets a sign-in challenge cookie and sends the browser to Google. While it starts, the button reads "Opening Google…". If it can't start, a red line suggests the username and password form instead.
  2. **Coming back:** Google returns through Neon Auth to `/auth/google/complete?neon_auth_session_verifier=…`. `src/proxy.ts` runs Neon's middleware on that one path only, swaps the verifier for a new Neon session, and reloads the page without it. Any Neon session the browser already had is left out of the swap. The new session's email and name go into a signed, http-only `google_return` cookie that lasts two minutes, works on this page only and is used once.
  3. **Signing in:** the `/auth/google/complete` route reads the Google email from the `google_return` cookie and nothing else. A Neon session on its own isn't proof of a Google sign-in, so it's ignored (#320).
     - **Existing player:** if a player's account has verified that email, they're signed straight in and sent to `?next=` (default `/`).
     - **Unverified email:** if the account with that email never verified it, Google sign-in doesn't open it, because someone else may have made it. The player returns to `/player-login` with a red error telling them to sign in with their username and password (or reset the password), verify the email, then use Google. **Finish your profile** applies the same rule.
     - **First-time player:** no account is created yet. The verified email and Google name go into a signed, http-only `pending_google_signup` cookie (30 minutes), and the player goes to **Finish your profile** (`/player-signup/finish`).
  4. **Failures:** a cancelled sign-in, a missing or expired `google_return` cookie or an unverified Google email returns to `/player-login` with a red error.
  - **Safety:** accounts are matched only by an email read from the server-side Neon session. There is no server action that signs in by an email the browser sends.
  - **The `/api/auth/*` proxy:** it forwards only `POST sign-in/social`, `GET get-session` and `POST sign-out`, and everything else returns 404. On `POST sign-in/social` it also strips `oauth_query` (added automatically by Neon Auth's client SDK on `/connect/*` pages) so Google sign-in always finishes through `/auth/google/complete`. Neon's own email sign-in and sign-up aren't reachable on this domain. Neon Auth's own address is public, though, so a Neon session never signs a player in by itself.
  - **Neon users and passwords:** the app creates Neon users only to email verification codes. When no player password is involved, such as changing an email or resending, the Neon user gets a random password nobody knows.
  - **Neon Auth settings:** the Google provider must be enabled, using Neon's shared credentials or your own client. Localhost must be allowed for local development, and each deployed domain must be a trusted origin.
  - **Required environment:** every deployment needs `NEON_AUTH_BASE_URL` (that environment's branch's Neon Auth URL) and `NEON_AUTH_COOKIE_SECRET` (a random value, at least 32 characters). There are no built-in fallbacks.
    - **On first Google use without them:** the `/api/auth` request fails with "Neon Auth isn't configured", and the return page reports that sign-in didn't finish.
    - **What still works:** everything else, including builds.


### Player sessions & sign-in protection

- **Session cookies:** `player_session` is a signed, http-only cookie (30 days). It carries the account's **session version** (`player_accounts.session_version`). Changing the password on the profile, or resetting it, moves the version on: every other device is signed out on its next request, and the device that made the change gets a fresh cookie and stays signed in. Cookies from before session versions existed count as version 0, so they stay valid until the first password change.
- **Signing key:** player, guest and pending Google sign-up cookies share one resolver (`src/lib/auth/session-secret.ts`). In production a secret of at least 32 bytes is required; the built-in development secret is never used there.
- **Failed sign-in throttling:** after 10 failed sign-ins for the same username or email from the same client address within 15 minutes, `/player-login` answers "Too many sign-in attempts. Try again in N minutes." for 15 minutes, even with the right password. Other addresses and other accounts are unaffected, and a successful sign-in clears the count. Attempts are stored in `auth_rate_limits` as an HMAC of the identifier and address, never in plain text. If the throttle store is unavailable, sign-in works as before.
- **Other limits:** signing up, asking for a password reset, sending a verification email and entering a code are limited too. Past a limit, the form answers "Too many attempts. Try again in N minutes." and does nothing else. They use the same storage as sign-in throttling, and also let people through if it is unavailable. The numbers live in `AUTH_LIMITS` (`src/lib/auth/login-throttle.ts`):

  | Action | Limit |
  |---|---|
  | Sign up | 20 submissions in 15 minutes from one address |
  | Ask for a password reset | 5 an hour for the same username or email, whether or not it has an account, and 20 in 15 minutes from one address |
  | Send a verification email (resend or change email) | 5 an hour per account, and 5 an hour to the same email |
  | Enter a reset or verification code | 10 in 15 minutes for an email from one address, 50 an hour for an email from anywhere, and 30 in 15 minutes from one address |

  - A correct code clears the counts for that email.
  - If signing up would pass the limit for the email, the account is still created and only the email is skipped.
  - Limits that count a whole address are skipped when the host reports none, and for requests from the same machine (local development and browser tests).
- **Security headers:** every response stops other sites from showing the app in a frame, limits what other sites see of the address to the domain, and turns off camera and microphone access. They are set in `next.config.ts`.
- **Neon Auth test page:** `/neon-auth-test` is a developer tool and returns 404 in production.
