# Push alerts in the mobile app

How the iOS and Android app gets the same poll alerts as the PWA (#354), and what to set up before one can arrive on a phone. What players see is in [pages/polls.md](pages/polls.md#push-alerts).

## Setup for the owner

None of this is in the repo. Until step 1 is done, turning on alerts shows "Alerts aren't set up in this version of Relly yet." and doesn't ask for permission.

1. **Expo project:** run `eas init` in `apps/mobile`, then set its project ID as `EXPO_PUBLIC_EAS_PROJECT_ID` for EAS builds and in your local shell. `app.config.ts` reads it.
2. **iOS:** run `eas credentials` and let EAS create an Apple push key. This needs a paid Apple Developer account.
3. **Android:** create a Firebase project for `com.relly.pickleball`. Add its `google-services.json` to EAS as a file variable named `GOOGLE_SERVICES_JSON`, and upload its FCM V1 service account key with `eas credentials`.
4. **New build:** these are native settings, so make a new development or store build. Expo Go and over-the-air updates are not enough.
5. **Optional:** if you turn on enhanced push security in Expo, set `EXPO_ACCESS_TOKEN` in Netlify. Without it, sends would then be refused.

To test, turn on alerts on a phone, then publish a poll from another account. Failures are saved in `poll_notification_deliveries.error_message`. For errors from Apple or Google, look at the Expo dashboard.

## How it works

- **Storage:** `push_subscriptions` holds browsers (`transport = 'web'`) and phones (`transport = 'expo'`, with the Expo token in `endpoint`). Sharing the table means the audience, alert settings and delivery log apply to both.
- **Who owns a phone:** the token is unique, so a phone that signs in to another account and turns alerts on moves to it, and the old account gets no more alerts there. `device_id` names one install, so a new token replaces its old one.
- **API:** `PUT` and `DELETE /api/v1/push/tokens` turn one phone on and off. `GET`, `PUT` and `DELETE /api/v1/push/preferences` read, save and reset the same settings as the PWA, with optional `groupId` and `pollId`.
- **Sending:** `WebAndExpoPushTransport` (chosen in `src/lib/server/dependencies.ts`) sends each alert to browsers and, up to 100 at a time, to Expo. Expo gets 5 seconds to answer. A failed send is recorded and never undoes the poll change.
- **On the phone:** `apps/mobile/src/lib/push-device.ts` holds the rules. Permission is asked for only when the player turns alerts on. The phone registers again on each start and sign-in. Signing out removes the token; if the server can't be reached, the phone stops alerts itself.
- **Tapping an alert** opens its group, poll or session. A signed-out player signs in first. Any other address opens Home.

## Push receipts are not stored

Expo answers each send at once with a ticket, and about 15 minutes later offers a receipt saying whether Apple or Google took it. We use only tickets:

- Tickets already report `DeviceNotRegistered` for phones Expo knows are gone, and those are removed.
- Reading receipts needs a scheduled job and another table, and this app has no scheduled jobs.

The cost is that a removed app can stay registered until Expo reports it in a ticket, and wrong Apple or Google credentials show up only in the Expo dashboard. Add receipts if either becomes a problem.
