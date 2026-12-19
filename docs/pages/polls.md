# Court Polls & Push Alerts

Court polls let a group host or organizer propose a play date/time with multiple court options before a session, collect multi-select player availability, and confirm the final venue with optional Web Push notifications.

## Routes & Entry Points

- `/` (Home screen): Shows a compact **Court Polls** banner right below **Live Now** whenever the signed-in player has any open or upcoming confirmed polls across their groups, linking directly to each poll.
- `/g/[groupId]` (Group overview): Displays a clickable active/upcoming court poll banner directly beneath the primary session area whenever the group has an open or upcoming confirmed poll (hidden when none are active so the overview stays uncluttered).
- `/g/[groupId]?tab=polls`: Dedicated **Polls** tab (`Polls` or `Polls (N)` when active polls exist) showing the **Court Polls** card for group members and **+ New Poll** for hosts/organizers.
- `/g/[groupId]/polls/new`: Host/organizer form to create a poll with play date/time, voting deadline (before play starts), at least two court options (with optional map links and 1-tap **Recent group courts** pills populated from previously used group courts), and eligible audience selection drawn from active signed-in group members. When the group has a previous poll, the form automatically prefills its court options (with a **Clear courts** reset link), session label, and usual play time & voting lead time on the next day's date. Supports **Publish & notify** or **Save as draft**.
- `/g/[groupId]/polls/[pollId]`: Shared poll page for eligible players and hosts.

## Access & Permissions

- Unauthenticated visitors opening a poll link are redirected to `/player-login?next=/g/[groupId]/polls/[pollId]` and returned to the poll after signing in.
- Only eligible poll audience members (and group hosts/organizers) can view a published poll. Users outside the audience see a **Poll unavailable** state and cannot vote or receive alerts.
- Draft polls are only visible to group hosts/organizers.
- Only group hosts/organizers can publish a poll (**Publish & notify**) or confirm the venue (**Confirm & notify**).
- Only the poll's creator or the group owner can delete a poll via the bottom **Delete This Poll** section (**Delete Poll** button opening a destructive confirmation dialog).

## Voting & Confirmation Flow

- Poll cards and the poll page header display both the **Proposed play time** and **Vote by** deadline with the **time first** in bold and the **date secondary** in lighter text inside parentheses (e.g. `6:30 PM (Sat, Dec 19)`), so players can scan when voting closes and when play starts at a glance.
- While a poll is published and before the voting deadline, eligible players can select one or more courts they can make, or choose **Can’t make it** (mutually exclusive with court selections), and update their response until voting closes.
- While voting is open, eligible players and hosts can also tap **+ Suggest a court** to add another court option (with an optional map link or via 1-tap **Recent group courts**) directly to the poll (up to 12 options total; duplicate names are rejected).
- Voting closes automatically when the server clock reaches the voting deadline or when the host confirms a court, whichever happens first.
- Hosts see per-court availability counts, voter names, and the **Can’t make it** count, plus a compact **Finalize court** card showing the current leader and a **Pick Final Court →** button. Opening the sheet pre-selects the court with the most votes, displays the play time in time-first format with an optional **Change time** toggle, and confirms via **Confirm [Court] & Notify**.
- Confirmed polls display a highlighted confirmed venue banner with the court name, play time, and map link (when provided).
- Published and confirmed polls expose a full-width **Share poll link** button (with share icon) inside the poll title card so hosts or players can post the URL in a group chat.

## Push Alerts

- The permanent **Court Alerts** toggle lives in **Profile → `···` → Settings → Alerts** (account- and device-wide across all groups), using a compact switch control.
- On poll pages (`/g/[groupId]/polls/[pollId]`), if alerts are not yet enabled on the current device, a lightweight one-row **Court alerts** toggle prompt appears so players can opt in with one tap (and disappears once already enabled).
- Push alert status is checked per device (matching the current browser's active push subscription against the account's registered endpoints). If alerts are active on other devices, Settings notes this and lets the user toggle alerts on the current device too.
- Browser notification permission is only requested after toggling alerts on.
- On iPhone/iPad outside Home Screen standalone mode, a concise one-line note explains how to add Pickleball Matchmaker to the Home Screen before enabling alerts.
- Push delivery runs server-side using VAPID keys and the PWA service worker (`/sw.js`), formatting play times in the host's local timezone. Tapping a notification opens `/g/[groupId]/polls/[pollId]` even when the app is closed.
- Publish and confirmation actions commit database state before delivering push alerts and reuse a single durable notification event per action to avoid duplicate alerts on retries. Expired push subscriptions (`404`/`410`) are automatically pruned without blocking other recipients.
