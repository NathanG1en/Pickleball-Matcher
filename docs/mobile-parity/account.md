# Account recovery and Google sign-in: PWA and mobile

Compared in a browser build on 2027-01-02, with `scripts/parity/screens/30-account.mjs`. Neon Auth is off in the parity stack, so emailed codes come from `scripts/parity/seeds/30-account.mjs` and the Google account picker and `/api/v1/auth/oauth/google` responses are stand-ins; every recovery endpoint, code check, and profile/settings update ran against the local server. **Not yet tested on a real iPhone or Android device** (native Google Sign-In picker, deep links, and OTP autofill need a native build with OAuth client IDs; see [mobile.md](../pages/mobile.md#google-sign-in)).

| State | Compared | Differences left |
| :--- | :--- | :--- |
| [Forgot password](images/forgot-password.png) | Heading, field, helper text, disabled button | None |
| [Forgot password, sent](images/forgot-password-sent.png) | Non-revealing confirmation card, Enter Reset Code button | None |
| [Reset password](images/reset-password.png) | 6-digit code boxes, password fields, eye toggles, footer link | None |
| [Reset password, no email](images/reset-password-no-email.png) | Email Address field shown when `?email=` is omitted | None |
| [Reset password, link](images/reset-password-link.png) | `?token=` hides code boxes; invalid-link error alert | Mobile alert box has no drop shadow on a non-clickable box |
| [Reset password, mismatch](images/reset-password-mismatch.png) | Client validation alert, entered digits preserved | Mobile alert box has no drop shadow |
| [Reset password, done](images/reset-password-done.png) | Success alert, Sign In button | Mobile alert box has no drop shadow |
| [Verify email](images/verify-email.png) | Card layout, close button, 6-digit boxes, resend link | PWA shows its bottom tab bar beneath the screen; mobile opens as a full-screen stack route |
| [Verify email, signed out](images/verify-email-signed-out.png) | Email Address field shown, resend link hidden | None |
| [Verify email, wrong code](images/verify-email-wrong.png) | Error alert, code kept for retry | PWA highlights box 1 after focus returns; mobile's single hidden input highlights box 6 while selecting all digits so the next key starts over |
| [Verify email, resent](images/verify-email-resent.png) | Resend confirmation text replacing link | PWA shows bottom tab bar; mobile does not |
| [Verify email, done](images/verify-email-done.png) | Celebrating mascot, heading, email copy, Go to Profile button | Static mascot in browser preview (no Lottie confetti); PWA shows bottom tab bar |
| [Profile, no email](images/profile-no-email.png) | "No recovery email" warning card, Not now, Add email button | Profile hero and recap differences belong to separate profile work |
| [Profile, add email](images/profile-add-email.png) | Inline recovery email form, Send code, Cancel | Browser focus ring around focused input in web preview only |
| [Profile, unverified email](images/profile-email-unverified.png) | "Recovery email not verified" card, Resend code, Change email, Enter code | Mobile keeps both links on one line beside the button instead of wrapping each label |
| [Profile, change email](images/profile-change-email.png) | Pre-filled inline email form, Send code, Cancel | Browser focus ring in web preview only |
| [Settings, email](images/settings-email.png) | Settings › Account › Email card, Not verified tag, dashed divider, inline 6-digit code input, Resend code, Change Password below | PWA Settings is a centered dialog; mobile Settings is a bottom sheet |
| [Settings, wrong current password](images/settings-password-wrong.png) | Change Password fields, show/hide buttons, refusal under Current Password, Update Password | PWA confirms a change with a toast; mobile writes "Password updated" beside the button |
| [Google, finish signup](images/google-finish-signup.png) | Mobile "Finish your profile" card after `needs_profile` (`colin@example.com`, suggested username/name, gender chips, skill slider, Let's play) | PWA side stays on Sign In because `/player-signup/finish` requires a Neon Auth cookie |
| [Google, unverified email](images/google-unverified-email.png) | Conflict error banner on Sign In, Continue with Google button | Mobile alert box has no drop shadow |

Also compared in the browser build: Sign In (`/login`) and Sign Up (`/signup`) both render the **Continue with Google** button and `— or —` divider matching the PWA when `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` is set, and hide it when unset or in Expo Go.

![Reset password, mismatch](images/reset-password-mismatch.png)
![Verify email, done](images/verify-email-done.png)
![Profile, unverified email](images/profile-email-unverified.png)
![Google, finish signup](images/google-finish-signup.png)
