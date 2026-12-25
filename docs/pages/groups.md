# Group pages

For a deeper look at roles and visibility, see [synergy-and-privacy-system.md](../synergy-and-privacy-system.md).

## Find a group — `/players/groups`

Shows public groups and lets players search them. Requires a signed-in player account; unauthenticated visitors are automatically redirected to `/player-login?next=%2Fplayers%2Fgroups`.

- **Header:** unboxed header sitting directly on the canvas with category eyebrow ("Player groups"), page title ("Find a group"), and a responsive **+ Create Group** lime primary CTA (`/setup`) aligned horizontally for easy access across mobile and desktop.
- **Search:** full-width live search input with an embedded magnifying glass icon and clear button (`×`). Filters matching public groups in real time as the user types without a separate search button. The query is kept in sync with the URL (`?q=`) so searches can be shared or reloaded. Private groups never appear here.
- **Filter toggle:** an extra-small (`xs`), content-width segmented toggle directly below the search bar allowing users to switch between **All** public groups and **My Groups** (groups the player has joined or hosts).
- **Group cards:** entire cards are tappable links directly opening the group's dashboard (`/g/[groupId]`). Redundant full-width "View Group" buttons are eliminated. Each card shows the group name (with a 2-line clamp and ellipsis for exceptionally long names), role badge (Host, Organizer, or Member) when the viewer belongs to the group, and the number of active players:
  - **Groups the user is in:** displays a subtle right chevron (`>`) on the right side of the card, with role pills (yellow Host, blue Organizer, lime Member) alongside the title. Members leave from the group dashboard's options menu rather than a card button.
  - **Groups the user hasn't joined:** features an inline **Join** pill on the right side of the card, styled with a high-contrast black fill and white text so it does not compete with the top lime CTA.
- **Empty states:**
  - _A search with no results_ names the query (“No groups match “…””), notes that private groups never appear in search, suggests checking spelling or trying another name, and offers **Clear search**; signed-out visitors also get **Create an account** (signed-in players use the header's **+ Create Group**).
  - _No groups in My Groups_ shows a paddle rack with one open slot and informs the user they haven't joined or hosted any groups yet, with a button to discover groups under **All**.
  - _No public groups at all_ (no search entered) shows “No public groups yet”, suggests asking an organizer for an invite link, with no extra button for signed-in players (the page header's **+ Create Group** already covers it). Signed-out visitors get **Create an account**, which leads to signup and then on to `/setup`.
- **First-visit contextual tooltips:** newly created player accounts see compact, unnumbered lime-green, black, and cream tooltips the first time they visit each major page (`/players/groups`, `/g/[groupId]`, `/setup`, `/g/[groupId]/sessions/new`, `/g/[groupId]/sessions/[sessionId]`, `/players`, and `/training`). Each page only shows tips for controls currently visible on screen (for example, joining, viewing live sessions, starting a session, Roster/Leaderboard/Activity tabs, and the `···` group menu to adjust settings or leave). Players can click **Skip** (or press `Escape`) at any time to dismiss tooltips across all pages, or choose **Replay Tutorial** in the account `···` menu to reset seen pages and start again from `/players/groups`.

## Create group — `/setup`

Requires a signed-in player account. The creator becomes the host and is added to the roster automatically.

- **Layout:** centered card fitting within the viewport without scrolling on mobile and desktop, with a top-right close button (`×`) returning to `/players`.
- **Fields:** Group name (up to 80 characters) and a checkbox to make the group public.
- **Submit:** **Create Group** stays disabled until a name is entered, and shows “Creating…” while saving. On success the page goes to the new group's dashboard.
- **Errors:** messages appear above the form, and the entered name and visibility are kept so the organizer can retry.
  - A signed-out player sees “Sign in to your player account to create a group.”
  - Any other failure shows a general retry message. Technical details go to the server logs and are never shown to the user.

## Group dashboard — `/g/[groupId]`

- **Responsive Layout:**
  - **Mobile:** single-column vertical flow (Top App Bar → Header Card → Primary Session CTA / Active Session → Pill Tabs → Active Tab Content).
  - **Desktop (`lg:`, `max-w-[1200px]`):** 2-column grid (`360px` sticky left column containing the Group Header Card and Primary Session CTA / Active Session; `1fr` right main column containing the full-width segmented tab bar and active tab content).
- **Top App Bar:** positioned directly above the header card with a chevron back button (`←` / `ChevronLeftIcon`) linking to `/players/groups` (Find Groups) and action controls (**Share** and **Settings** / **Group options**).
  - **Hosts & Organizers:** see a direct **Settings** button with a gear icon (icon-only `40px` square on narrow mobile screens; gear icon + `Settings` label on `sm:` / desktop) that opens the Group Settings modal directly (General, Organizers, Permissions, and Danger tabs, including **Leave Group** for non-host organizers).
    - The **Permissions** tab separates **Organizer Permissions** (`Edit group name`, `Edit group privacy`, `Manage organizers`, `Manage member permissions`, `Delete group`) from **Regular Member Permissions** (`Start open play sessions` and `Revise completed sessions`, both off by default, allowing regular group members to start an open play session when none is active or revise ended sessions). When `Revise completed sessions` is enabled, an **Editing window after session ends** preset dropdown (`2 hours`, `6 hours`, `12 hours`, `24 hours`, `48 hours`, or `No limit`) controls how long regular members can edit ended Open Play and scheduled sessions; hosts and organizers are unaffected by the window. When the host enables `Manage member permissions`, assigned organizers can toggle Regular Member Permissions and adjust the editing window while Organizer Permissions remain host-only.
  - **Regular Members (non-organizers):** see a compact `···` **Group options** menu with **Leave**.
- **Group Header Card:** styled with a `16px–20px` border radius (`rounded-2xl`) and lighter `2px` black border matching the player profile cards.
  - A small rounded-square green badge containing the reusable animated paddle-and-ball icon (`AnimatedSessionSignOffIcon`) sits directly to the left of the group name (rendered in its original capitalization without forced uppercase); clicking it replays the ball roll animation and nudges the group name sideways.
  - Directly under the title sits static metadata: a soft mint privacy pill (`Public Group` / `Private Group`) with no heavy button-like border, and the active roster count (`X players on roster`).
  - After a session ends (for 12 hours), a `Last session · [Date]` / `See summary →` footer strip is displayed across the bottom of the card, while the header badge icon replays the post-session sign-off roll animation when returning from ending a session.
  - Decorative streak, active, or status tags are omitted to keep the header uncluttered.
- **Primary Session CTA / Active Session Card:**
  - When a normal session is active, the clickable **Active Session** banner renders in soft lime (`bg-[#ECFF96]`) with a `2px` black border and `3px` offset shadow: a single horizontal header row with a pulsing green live dot, bold black `LIVE SESSION` title (or custom session name) with inline round tag (`· RN` once a round is underway), and a solid black `View →` CTA on the right (plus a compact white stop-icon button with confirmation dialog for hosts and organizers; no date or bottom button bar). When a round is in progress, a subtle `1px` divider reveals compact single-line court rows (`Court N:` with a black/lime `You're here` tag on the viewer's court, a crisp white highlight and `· Serves` indicator on the team serving first for pending matches matching the live session view, and plain bold black tabular scores when completed). Clicking anywhere on the banner navigates to the session.
  - When an **Open Play** session is active, the clickable status banner renders in the same soft lime (`bg-[#ECFF96]`) container with a `2px` black border and `3px` offset shadow: a pulsing green live dot and bold black `OPEN PLAY` title (or custom session name when renamed; no pill wrapper or date) on the left and a solid black `View →` CTA on the right (plus a compact white stop-icon button with confirmation dialog for hosts and organizers; no bottom button bar). Once at least one game has been completed, a subtle `1px` divider reveals a single compact `Last:` matchup line with graceful wrapping and a plain bold black tabular score (`11–9`) on the right. Clicking anywhere on the banner navigates to the session.
  - When no session is active and the viewer is an organizer, a single full-width bright lime-green button (**Start New Session** with a circular play icon) sits directly below the header card. Tapping it opens a slide-up bottom sheet on mobile (or centered modal on desktop) offering session format choices:
    - **Predetermined Matchmaking:** auto-paired rounds with fair sit-outs.
    - **Open Play:** pick your own teams and log games, with an optional **Session Date** picker (defaulting to today, max today) to backdate the session before tapping **Start Open Play →** to create and open the Open Play manager page directly.
  - When a recent completed session exists, a subtle footer strip inside the header card (`Last session · [Date]` / `See summary →`) opens the **Session Summary** bottom sheet on mobile (or centered modal on desktop) showing Players, Games, Court Time, Top Duo, Closest Matches, and a link to the full session page.
  - When no session is active and the viewer is not an organizer:
    - If the host has enabled **Start open play sessions** under Group Settings → Permissions, regular signed-in group members (on the roster under their own account; a guest player saved on the same device does not count) see a full-width lime **Start Open Play** button that immediately creates and opens a live Open Play session.
    - Otherwise, a clean "No Active Session" card explains that games will appear when an organizer starts play.
  - When the viewer is not a group member, the **Join Group** card is shown.
- **Active Court Poll Banner / Create a Poll CTA:** directly below the Primary Session CTA / Active Session card (in the left column on desktop and above the tabs on mobile):
  - When an open or upcoming confirmed court poll is in progress, displays the clickable active court poll banner (showing title, status, vote count, time-first proposed play time & voting deadline, and `Vote →` / `Join →` / `View →`).
  - When no poll is active or upcoming, signed-in group members see the secondary full-width white **+ Create a Poll** button (opening the **Court Vote** / **Open Signup** bottom sheet for hosts/organizers, or linking directly to **Open Signup** for regular members).
- **Tabs (`Roster`, `Activity`, `Polls`, `Leaderboard`):** standalone rounded-full pill tabs on mobile and a full-width segmented tab bar on desktop (`Roster (N)`, `Activity`, `Polls` / `Polls (N)` when active polls exist, `Leaderboard`):
  - **Roster:** the butter-yellow roster container with roster search (`"Search name or username"`), filter dropdowns (All, Pinned, Organizers, Members, Guests), gender filter, and sort options arranged horizontally inline on desktop.
    - By default, the roster displays the first 5 players with a **View all N players** / **Show fewer** toggle button at the bottom of the list when more than 5 players are present (searching or filtering automatically displays all matching players).
    - Adding players is streamlined into two compact buttons in the roster header: **Import** (on the left, with an arrow-into-bracket import icon) and **Add** (on the right).
      - **Add** opens a slide-up bottom sheet on mobile (or centered modal on desktop) with **Find Player** (live username search, a default list of addable registered accounts, and a scoped list of guests from other groups the organizer belongs to) and **Add Guest** (clean guest name, gender, and `RatingSlider` form with an **Add Guest to Roster** CTA) tabs, dismissed via `×`, drag handle, or backdrop tap without a bottom Done button.
      - **Import** opens its own **Import Players** bottom sheet (or centered modal on desktop) supporting three bulk import methods for hosts and organizers:
        - **Paste List:** paste one player per line (plain names, optional DUPR rating and gender, `@username` handles for registered accounts, and numbered/bulleted chat lists), using the formatting example as textarea placeholder text, with default rating/gender fallbacks and an editable review step that highlights guests with the same name already in the group and skips duplicates already on the roster.
        - **From Group:** select another group the organizer belongs to, filter and check players (both linked accounts and guests — importing a guest from a group you organize reuses their shared guest account so their rating stays unified across groups, while a guest from a group you only belong to is added as a new guest with the same name and rating; with players already on the target roster marked `In Roster`), and import them in one batch.
        - **CSV File:** upload a `.csv`/`.tsv` file (with a **Download template** button for `players-template.csv`) into the same editable review and deduplication step.
    - A compact single-line role legend (**Host** yellow crown, **Organizer** blue star) sits directly above the roster list.
    - Each player row features a varied pastel circular avatar with initials and compact corner badges (a lime-green top-right pin badge when pinned; a yellow crown bottom-right badge for **Host** or a blue star bottom-right badge for **Organizer**), a two-line single-line-truncated text column (Line 1: display name, or `@username` if no display name; Line 2: `@username · rating`, or just rating when no username), and a single compact `···` action menu on the right for organizers (`Pin / Unpin`, profile/guest/role actions — for guests, divided into profile actions `View profile` / `Share profile`, management actions `Edit guest` / `Link/merge account`, and destructive `Remove player`). **Host** rows retain a soft yellow background and **Organizer** rows a soft blue background. No guest badges or active indicators are shown.
  - **Leaderboard:** crisp white bordered list ranking group roster players with at least 5 rated games played by skill rating and games played (labeled `Rating`), using standard competition ranking so tied ratings share the same rank and the next distinct rating skips accordingly (e.g. `#1`, `#2`, `#2`, `#4`), highlighting `#1` with a lime badge and soft lime row fill, without inline organizer/host badges (role badges appear in the Player Account Preview sheet/drawer). Players whose profile or rating stats are hidden from the viewer remain ranked on the leaderboard but display `—` instead of their numeric rating. Players with fewer than 5 games are excluded from the leaderboard (and show `—` for rank in the Player Account Preview); if no players qualify yet, an empty state explains the 5-game requirement, and if some roster players have not qualified yet, a subtle footer notes the 5-game minimum. If the order changed since this device last showed it, rows slide from their old places to their new ones.
  - **Polls:** dedicated tab listing all group **Polls** with **`+ New Poll`** in the header (opening the **Court Vote** / **Open Signup** bottom sheet for hosts/organizers, or going straight to **Open Signup** for regular members) and poll cards with status pills, deadlines, response counts, and live per-court vote/signup progress bars; see [polls.md](./polls.md).
  - **Activity:** groups member activities including **Weekly Training** plans & challenges, **Tournaments** (`+ Create Tournament` and brackets), and **Past Sessions** with a compact **List | Calendar** segmented tab toggle (switching between the chronological list and a monthly calendar view — rendered as clean Apple Calendar-style week rows on mobile with a color-coded bar underneath each active date reflecting how many games were played, and boxed tiles with session-count bubbles on desktop — plus a selected-day inspector), where each session shows the session name (or date), player count, game count, a `Summary →` trigger opening the **Session Summary** bottom sheet/modal, and a compact `···` options menu for organizers.
  - **Player Account Preview:** tapping any player across Roster, Leaderboard, or Activity opens a slide-up bottom sheet on mobile or a right-side slide-over drawer on desktop (`md:`).
- **Feedback toasts:** Success feedback (e.g. adding a player or guest) uses a compact toast placed at the bottom of the screen on mobile devices so header navigation and group title remain clear and accessible. On larger screens it stays in the top-right corner. It includes an accessible announcement, a dismiss control, and a visual loader progress bar running along the bottom indicating how long the notification will remain visible before auto-dismissing.

## Join a group — `/g/[groupId]/join`

This is the page the share/invite link opens.

- **Already a member:** when opened directly, shows a way back to the group. When the link includes `?next=` to a destination inside the group, members continue there directly without another confirmation step. When joined as a guest on this device, the direct page also shows **Not you? Switch guest** (clears the guest cookie for this group and returns to the join form) and **Sign in**. Guest sessions last 24 hours; guests can also choose **Switch guest** or **Sign in** from the group's `···` menu. If switching fails on the server, the join page shows "Couldn't switch guest. Please try again." and the `···` menu leaves the guest signed in.
- **Signed in:** greets the player by display name and offers **Join Group Now**.
- **Continuing to a shared link:** when the page is opened with `?next=` pointing inside this group (a shared session link, for example), joining continues there. The sign-in and sign-up links carry it along. Links outside the group are ignored.
- **Signed out:**
  - **Sign in / Create account:** after signing in or creating an account, the player comes back to this page to join the group.
- Unexpected failures show a general "try again" message; the technical details go to the server logs.

## Group Roster — `/g/[groupId]/players`

Displays the regular players and skill ratings for the group.

- **Header:** a 44px **← Back to Group** button, the group title ("[Group] Roster", which wraps on narrow phones instead of overflowing), and a role-appropriate description.
- **Organizer controls:**
  - When viewed by an organizer, the shared **Add Player or Guest** sheet (also used by Open Play check-ins) allows searching registered accounts by name or `@username` to add them to the roster; added players switch to a dimmed **✓ Added** state while the sheet stays open, alongside an **Import Players** button opening the bulk import sheet (**Paste List**, **From Group**, and **CSV File**).
  - Initial player addition form for creating local guest players with custom or preset skill ratings.
  - Pin controls to pin important regular players to the top of the roster list (saved per group so pins persist across the group roster and session attendance screens).
  - Delete action to remove a player from the roster (with confirmation modal).
- **Roster list controls:**
  - **Search:** Search players by name or `@username`.
  - **Filter:** Filter by pinned players, account members, or guests, as well as by gender (Male/Female).
  - **Sort:** Sort by Name (A–Z / Z–A), Rating (High–Low / Low–High), or Games Played (Most–Least / Least–Most).
- **Privacy and details visibility (Dashboard Roster & Dedicated Roster):**
  - Unlinked guest players show their rating, gender, and games played.
  - For account players:
    - Players viewing their own entry on the roster can always see their own rating, gender, and games played.
    - If a player sets their profile or rating stats visibility to **Only You** (or private), their rating and gender are masked from all other viewers. Only the number of games they have played in that group (e.g. "X games") is shown. They are also sorted to the bottom when sorting by rating or games played to prevent rank inference.
    - If a player sets their visibility to **Group Members**, fellow group members can view their details, while non-members/public visitors only see their games played with rating and gender hidden.
    - Linked player usernames provide clickable links to their profile page (`/players/[username]`). For non-organizers, a right chevron or dropdown item also links to the profile.
- **Player Account Preview Bottom Sheet:**
  - Tapping a player across **Roster**, **Leaderboard**, or **Activity** (past session matches and sitting-out lists) opens a slide-up **Player Account Preview** bottom sheet without losing scroll position or active search/filter state.
  - Inner row controls (`...` menu, `@username` link, and `View profile` link) perform their action directly without triggering the preview sheet.
  - Displays the player's avatar, display name (promoting `@username` if display name is absent), `@username`, role badge (Host/Organizer), and 3 quick stat tiles (Rating, Games, and Group Rank, masked to `—` when profile/rating privacy restricts visibility).
  - For linked accounts, provides a full-width `View Full Profile →` primary CTA plus secondary group management actions (`Pin / Unpin`, `Remove` for authorized organizers).
  - For unlinked guests, hosts and organizers get a `View Guest Profile →` link (opening `/guests/[shareToken]`; anyone with that link can claim the guest, so other viewers aren't sent it) and `Link/Merge Account` (linking to a public account preserves the guest's match history and uses the account's starting rating; merging two distinct guest profiles combines their match history into one shared profile across their groups). Guest merge candidates show their starting and current ratings. When starting ratings differ, the organizer must choose which rating the shared profile keeps; the merged profile's rating is recalculated from that starting rating. A guest profile is not offered as a merge candidate for itself. Merges preserve any already-used starting-rating edit. Linking or merging combines match history without ever showing a player both sitting out and playing in the same round. Also provides `Share Profile` (restricted to hosts and organizers), `Pin / Unpin`, and `Remove`.
    - **Edit Guest Modal** (opened from `Edit guest` in the roster `···` menu): allows hosts and organizers to update a guest's name and gender, plus a one-time **Starting Rating** edit (`1 edit available` badge with an **Edit** button, blocked once the guest has played rated matches in multiple groups). Clicking **Edit** reveals an inline double-entry form (**New starting rating** and **Confirm new rating** with current rating and `2.0–8.0` range helper text), followed by an inline **Change starting rating?** confirmation (**Confirm rating change** / **Go back**) that replays group ratings and permanently removes the edit option once used.
  - Supports mobile dismissal via dimmed backdrop tap, swiping down on the drag handle, the top-right `×` button, or `Escape`.

## Add to Home Screen tip

- A yellow tip card ("Save 1-Tap App to Your Phone") offers **Install App to Home Screen →** where the browser supports it, or step-by-step install instructions on iPhone and Android (and a browser-menu fallback on desktop). It never shows when the app is already installed, and a 44px **×** dismisses it for good on this device.
- On desktop it sits at the bottom of the right-hand column; on phones it appears at the very end of the group dashboard, after Past Sessions, so it never comes between the roster and the group's main features.

## Visual Styling & Design System

- **Crisp Neo-brutalist Borders**: Page headers, public group cards, weekly training cards, roster containers, and search drawers use crisp black borders (`border-2 border-black`) without drop shadows.
- **Interactive Element Shadows**: Offset drop shadows are reserved exclusively for interactive elements like action buttons ("+ Create Group", "View Group", "Join", "+ Record", "Resume Session").
