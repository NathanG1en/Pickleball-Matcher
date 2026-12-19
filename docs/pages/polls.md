# Court Polls & Push Alerts

Court polls support two modes:
- **Vote on a Court**: A group host or organizer proposes a play date/time with multiple court options before a session, collects multi-select player availability, and confirms the final venue with optional Web Push notifications.
- **Open Signup**: Any active signed-in group member can post one or more **court & time** slots (auto-signing themselves up for their initial slots) so others can join one or multiple slots or add their own court & time slot — no voting deadline or single-venue host confirmation required.

## Routes & Entry Points

- `/` (Home screen): Shows a compact **Court Polls** banner right below **Live Now** whenever the signed-in player has any open or upcoming confirmed polls across their groups, linking directly to each poll.
- `/g/[groupId]` (Group overview): Displays the clickable active/upcoming court poll banner directly beneath the primary session area when a poll is in progress, or a full-width secondary **+ Create a Poll** button for signed-in group members when no poll is active.
- `/g/[groupId]?tab=polls`: Dedicated **Polls** tab (`Polls` or `Polls (N)` when active polls exist) showing the **Polls** card with **`+ New Poll`** in the header (opening the **Court Vote** / **Open Signup** bottom sheet for hosts/organizers, or going straight to **Open Signup** for regular members) and live per-court vote/signup progress bars on each poll card.
- `/g/[groupId]/polls/new?type=vote|open_signup`: Dedicated creation form for the chosen poll type (**Vote on a Court** for hosts/organizers, or **Open Signup** for any active signed-in group member). Vote polls take a play date/time, voting deadline (before play starts), and 2+ court options (with an optional **Different time per court** toggle to set individual times per court); Open Signup polls take 1+ court & time slots. Each court option uses a **location autocomplete** search (surfacing recent group courts and OpenStreetMap places) instead of manual Map URL fields; selecting a location displays the court name, street address, straight-line Haversine distance when browser location is available, an external **Open Map** link (Google Maps or Apple Maps), a clear (`×`) button, and a play-time weather forecast pill (temperature, rain chance, wind speed, highlighted in yellow for adverse rain/wind). The **Invite** segmented toggle sits directly on the canvas defaulting to **Everyone (N)** with **Pick players** to narrow the invite list when needed. When the group has a previous poll, the form automatically prefills its court options (including saved location metadata), session label, and usual play time & voting lead time on the next day's date. Supports **Publish & notify** or **Save as draft**.
- `/g/[groupId]/polls/[pollId]`: Shared poll page for eligible players and hosts.

## Access & Permissions

- Unauthenticated visitors opening a poll link are redirected to `/player-login?next=/g/[groupId]/polls/[pollId]` and returned to the poll after signing in.
- Only eligible poll audience members (and group hosts/organizers) can view a published poll. Users outside the audience see a **Poll unavailable** state and cannot vote or receive alerts.
- Draft polls are visible to group hosts/organizers and to the poll's creator.
- Only group hosts/organizers can publish a **Vote** poll or confirm a venue; the creator of an **Open Signup** poll can also publish their own draft.
- Only the poll's creator or the group owner can delete a poll via the `···` overflow menu on the poll title card (**Delete Poll**, opening a destructive confirmation dialog).

## Voting & Confirmation Flow

- Poll cards and the poll page header display both the **Proposed play time** and **Vote by** deadline with the **time first** in bold and the **date secondary** in lighter text inside parentheses — using relative labels (`Today`, `Tomorrow`, `In 2 days`, `Yesterday`) for nearby dates and a short date otherwise (e.g. `6:30 PM (Tomorrow)`).
- While a poll is published and before the voting deadline, eligible players can select one or more courts they can make, or choose **Can’t make it** (mutually exclusive with court selections), and update their response until voting closes. Each court card displays its court name, a clickable pin link (`3.2 mi · Map` when viewer location is available, or `Map`) opening turn-by-turn directions in Google Maps or Apple Maps, a play-time weather pill (`62°F · 10% RAIN · 6 MPH`, highlighted in yellow for adverse weather), and a vote/signup count pill. Suggesting a court or adding an Open Signup slot also uses the location autocomplete input.
- On **Open Signup** polls, every eligible player sees each slot's time-first schedule, how many players have joined, and the names of everyone signed up; players can join multiple slots, switch to **Can’t make it**, or tap **+ Add a court & time** to post another slot (including the same court at a different time). Signups remain open until the latest slot's play time passes, with no host venue confirmation step.
- Voting closes automatically when the server clock reaches the voting deadline or when the host confirms a court, whichever happens first.
- Hosts see per-court availability counts, voter names, and the **Can’t make it** count, plus a compact **Finalize court** card showing the current leader and a **Pick Final Court →** button. Opening the sheet pre-selects the court with the most votes, displays the play time in time-first format with an optional **Change time** toggle, and confirms via **Confirm [Court] & Notify**.
- Confirmed polls display a highlighted confirmed venue banner with the court name, address and distance (when available), play time, weather pill, and an external Google Maps / Apple Maps directions link.
- Published and confirmed polls expose a compact **Share** button (with share icon) next to the `···` menu in the poll title card so hosts or players can post the URL in a group chat.
- While voting is open, eligible players and hosts can tap **Suggest new time** (or **+ Suggest time** once alternate times exist) to open an inline time + relative-day picker (**Add time**) inside the poll title card. Proposed times appear under **Alternate times** with a **`+1 · N`** upvote toggle pill, and hosts can 1-tap apply a suggested time from the **Pick Final Court** sheet.

## Push Alerts

- The permanent **Court Alerts** toggle and separate **Manage Notifications** section live in **Profile → `···` → Settings → Alerts** (account- and device-wide across all groups), and are also accessible from any poll page via **`···` → Manage Notifications**.
- **Manage Notifications** lets each player toggle optional activity alerts for **New court proposals**, **Votes on the poll**, and **New times proposed** (excluding their own actions). **Final court confirmations are always sent** whenever push alerts are enabled.
- On poll pages (`/g/[groupId]/polls/[pollId]`), if alerts are not yet enabled on the current device, a lightweight one-row **Court alerts** toggle prompt appears so players can opt in with one tap (and disappears once already enabled).
- Push alert status is checked per device (matching the current browser's active push subscription against the account's registered endpoints). If alerts are active on other devices, Settings notes this and lets the user toggle alerts on the current device too.
- Browser notification permission is only requested after toggling alerts on.
- Platform-specific one-line instructions adapt automatically: iPhone/iPad outside Home Screen mode shows Safari Share → Add to Home Screen guidance, Android shows Chrome / `⋮ → Add to Home screen` guidance (or Chrome permission steps if blocked), and unsupported in-app browsers prompt Android users to open in Chrome.
- Push delivery runs server-side using VAPID keys and the PWA service worker (`/sw.js`), formatting play times in the host's local timezone. Untitled polls default to the group name for both the poll title and notification heading, and publish alerts read `"<Sender> is proposing pickleball at <time> <today/tomorrow/in X days>. Vote now?"` (or `"Join now?"` for Open Signup). Tapping a notification opens `/g/[groupId]/polls/[pollId]` even when the app is closed.
- Publish and confirmation actions commit database state before delivering push alerts and reuse a single durable notification event per action to avoid duplicate alerts on retries. Expired push subscriptions (`404`/`410`) are automatically pruned without blocking other recipients.
