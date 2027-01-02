# Home — `/`

The home page provides a modern, editorial neo-brutalist entry point to **Relly**, getting players back to their groups and running sessions quickly. When signed out, `/` renders a full-screen Duolingo-style welcome directly on the canvas: on mobile, clickable waving **Relly**, the **Relly** wordmark, and **Fair rounds. Fresh partners.** sit centered above bottom-anchored **Sign In to Play →** / **Create an Account** buttons; on desktop (`lg:`), it splits into a 2-column layout with an oversized clickable **Relly** filling the left side and the **Relly** wordmark, **Fair rounds. Fresh partners.** tagline, and auth actions stacked on the right. When signed in, the hero card centers clickable **Relly** and a personalized encouraging prompt (such as an approaching game milestone, monthly partner count, win streak, comeback nudge, or playful pickleball tip) above the `Playing as @username` + **View Profile →** bar. Static section containers (**Live Now**, the hero card, and **Your groups**) use crisp black borders without offset drop shadows, reserving drop shadows for clickable controls and action cards.

## Responsive Navigation System

The application features an Instagram-inspired responsive navigation system shared across the platform:

- **Top Navigation Bar:**
  - **Desktop (`md` and up):** Compact editorial neo-brutalist header (`h-16`) with peeking **Relly** without an exclamation mark (hover replays the peek) and wordmark on the left, quick navigation pill links (**Home**, **Groups**, **Players**, **Training**) in the center when signed in, and player profile avatar with account dropdown (or **Sign In**) on the right.
  - **Mobile (`< md`):** No static top bar on initial load (`hidden md:block`) to maximize vertical screen space; standalone PWA mode applies top safe-area padding (`env(safe-area-inset-top)`) directly to the main container. Once a page's inline header or hero scrolls out of view, a slim (`48px` + safe-area) cream contextual header (`MobileScrollHeader`) glides in at the top with screen-specific context and tap-to-top scrolling (on Home: peeking **Relly** without an exclamation mark + wordmark, plus **Sign In** when signed out).
- **Mobile (Fixed Bottom Navigation Bar):**
  - Persistent bottom bar with five core destinations for signed-in players:
    1. **Home** (`/`)
    2. **Groups** (`/players/groups`)
    3. **Players** (`/players/find`)
    4. **Training** (`/training`)
    5. **Profile** (`/players`)
  - Features recognizable icons with short normal-case text labels underneath.
  - The active destination is black with lime text, a black border, and a subtle neo-brutalist offset drop shadow (selection is shown in black across the app; solid lime is reserved for the main action on each screen).
  - Subdued inactive states.
  - Supports mobile safe-area insets (`env(safe-area-inset-bottom)`).
  - Page layouts reserve bottom padding (`pb-20 md:pb-0`) when signed in to prevent content from being obscured.
  - Omitted entirely for signed-out visitors.
  - Persists across group and session pages (`/sessions/`), keeping the **Groups** tab highlighted as active, with bottom padding (`pb-24 md:pb-8`) on session views to avoid covering controls.
- **Tab Subpage Memory:**
  - Each top-level navigation tab (**Home**, **Groups**, **Players**, **Training**, **Profile**) remembers the last subpage (including query parameters and active subtabs, such as a group's Activity or Leaderboard tab, the Groups list filter, or Training hub tabs) visited within that tab for the current browser session.
  - Switching from another tab (for example, **Profile** or **Training**) back to **Groups** or **Players** returns directly to that tab's last visited subpage and subtab.
  - Clicking the **currently active** tab button again resets that tab back to its root page (e.g., `/players/groups`, `/players/find`, `/training`, or `/players`).
- **Instant Navigation & Loading Skeletons:**
  - The root layout streams the top header bar immediately while the player account loads in parallel (`Suspense`), reserving mobile bottom-bar space via CSS so nothing shifts on arrival.
  - On cold load of `/`, a pure-CSS bouncing **Relly** (`running`) loading screen (`Warming up…`, compositor-only `transform`/`opacity`) displays immediately while the player session loads; it stays static when `prefers-reduced-motion: reduce` is enabled.
  - Once signed in, the hero, Recap entry card, and main action cards render immediately while **Live Now**, **Court Polls**, and **Your groups** stream independently in `<Suspense>` boundaries.
  - In production, the service worker (`/sw.js`) registers automatically and caches immutable static assets (`/_next/static/*`) and app icons cache-first so repeat cold PWA launches avoid redundant asset downloads. HTML navigations, API routes, server actions, and RSC payloads always hit the network.
  - Navigating between routes transitions immediately into a route-matched loading skeleton (`loading.tsx`) while server data loads, rather than waiting on the previous screen.
  - Skeleton placeholders use a GPU-composited shimmer sweep (`.neo-skeleton`) inside crisp black-bordered cream cards without offset drop shadows, and fall back to static placeholders when `prefers-reduced-motion: reduce` is enabled.

## Live Now

When any group the viewer belongs to has a session in progress, a single compact grouped banner appears at the top of the page so the hero section stays visible above the fold on mobile (and is hidden completely when 0 sessions are active). Inactive Open Play sessions that have passed the auto-close threshold are finalized before rendering so finished sessions never appear as live:

- **Header:** A slim top bar with a pulsing lime indicator dot and muted uppercase `LIVE NOW (<count>)` label.
- **Session rows:** Each active session renders as a horizontal, fully tappable row separated by thin 1px dividers showing the group name in bold display text (wrapping gracefully without truncation), a short muted status subtitle (`Round N in play`, `Lineup being set`, or `Open play running`), and a compact black **Court →** pill on the right.
- **What tapping it does:** Tapping anywhere on a row opens that running session with the viewer's court pinned at the top.

## Court Polls

Directly below **Live Now**, when the signed-in viewer has any active (non-expired, published) court polls they are eligible to vote in across their groups, a compact grouped banner appears (hidden completely when 0 votable polls are active; drafts, expired polls, and confirmed polls are omitted):

- **Header:** A slim top bar with a yellow indicator dot and muted uppercase `COURT POLLS (<count>)` label.
- **Poll rows:** Each active poll renders as a fully tappable row showing the group name (and optional poll title), time-first proposed **Play** time and **Vote by** deadline (or open signup slot count), and a compact black **Vote →** / **Join →** / **View →** pill on the right linking directly to `/g/[groupId]/polls/[pollId]`. See [polls.md](./polls.md).

## Hero

The signed-out hero displays the lowercase **relly** wordmark in Plus Jakarta Sans ExtraBold above the tagline. The desktop header and mobile scroll header use the same wordmark.

The hero section introduces the application's core identity with balanced, refined proportions that do not dominate the initial viewport:

- **Signed-In Encouraging Prompt:** Replaces the signed-out tagline with a personalized line streamed inside `<Suspense>` so the hero card renders immediately without layout shift. Prioritizes approaching game milestones (e.g. `Milestone: 1 match away from your 50th game!`) and recently reached milestones — pairing milestone prompts with hyped **Relly** (`hyped`) instead of the default waving **Relly** (`wave`) — then rotates deterministically each day across relevant personal activity prompts (new partners this month, active win streaks, weekly momentum, comeback nudges) and evergreen pickleball tips (`Ready to dink?`, `Don't forget to hydrate between rounds.`).
- **Signed-Out Tagline:** "Fair rounds. Fresh partners." beneath the lowercase **relly** wordmark.
- **Interactive Court Divider:** The centered decorative bouncing pickleball divider (horizontal lines with the interactive pickleball button) sits below the subtitle, extending wider across desktop viewports (`max-w-xl`).
- **Hero Footer / Contextual Actions:**
  - **Signed In:** Features a horizontally spread profile footer row beneath the divider spanning across the card with a neon-lime initial avatar and "PLAYING AS" @username on the left, and a distinct neon-lime "View Profile →" button on the right.
  - **Signed Out:** Welcomes visitors with the waving **Relly** mascot above the headline and integrates the **Sign In to Play →** and **Create an Account** actions within the card.

## Pickleball Recap Portal & Access

For signed-in players (see [recap.md](recap.md)):

- **First-launch portal slam**: If the player has not yet seen the current recap year (`seenRecapYears` in `uiPreferences`), the regular home screen renders normally and stays visible underneath. After 500ms, a lime-and-cream **Pickleball Recap** portal card (featuring the court-line frame, bouncing Lottie pickleball, large year numeral, and personalized ready message) slams diagonally in from the top-left, driven by `lottie-web` with top-left speed streaks and an impact starburst.
  - **Open Your 2026 Recap →**: Marks the recap year as seen and launches `/recap?from=home`.
  - **Go to Home** (or clicking outside the portal / pressing `Escape`): Marks the recap year as seen and dismisses the portal directly back to the visible home screen.
  - Under `prefers-reduced-motion: reduce`, the portal displays immediately in its settled pose without motion.
  - In development, visiting `/?recapPortal=1` replays the portal animation without persisting seen state.
- **Persistent home access**: Once the recap has been opened or dismissed, the normal home screen displays a lime **Your 2026 Recap** entry card below the hero linking to `/recap?from=home`. Peeking **Relly** appears without an exclamation mark until the player opens the recap.

## Main Actions

Three primary action cards provide fast, direct access to core features across both mobile and desktop (available to signed-in users). Each clickable card pairs a flat bordered icon badge (without a drop shadow) on `#FFFDF7` with a top-right chevron matching the 2026 Recap card (no redundant bottom CTA text):

1. **Find Groups:** Discover recurring pickleball groups and join rosters.
2. **Find Players:** Look up registered players by name or `@username`.
3. **Create A Group:** Invite members and track your sessions.

The mobile app has a fourth card, **Quick Session**, and an "In a rush? Start a Quick Session" link on its signed-out Welcome screen. Both open [Quick Session](quick-session.md).

## User States & Actions

- **Signed In:**
  - Active live session status cards (if in progress).
  - **Recovery email banner**: not shown on the home page; it lives on the player's own profile (see [profile.md](profile.md)), so the home page stays focused on playing. On the profile it appears while the player has no verified recovery email. It's one compact strip. With an unverified email it shows a yellow envelope tile, **Recovery email not verified**, the email, **Resend code · Change email** and **Enter code →** on the right (on a phone, the links and button share a row). With no email it reads **Add a recovery email** with **Add email →** and **Not now**. See [auth.md](auth.md).
  - Refined hero section containing waving **Relly** (or hyped **Relly** on milestone prompts), a personalized encouraging prompt, and the compact profile footer row (**Playing as @username** and **View Profile →**).
  - **Your 2026 Recap** entry card (and on first launch when unseen, the home screen slams in the Recap portal first).
  - **Your groups** listing showing all active groups.
  - Three main action cards (**Find Groups**, **Find Players**, and **Create A Group**).
  - Account logout is available via the Profile page and the desktop top navigation account dropdown.
- **Signed Out:**
  - Visitors see a single unified, vertically centered welcome hero section filling the available viewport height with "FAIR ROUNDS. FRESH PARTNERS." and integrated sign-in / registration options (**Sign In to Play →** and **Create an Account**).
  - Groups, player lists, action cards, and profiles are hidden from unauthenticated visitors.
  - Protected routes (`/players/groups`, `/players/find`, `/players`, `/players/[username]`, `/setup`) automatically redirect unauthenticated visitors to `/player-login`.


## Sign in — `/player-login`

After signing in, the player goes to the page in the link's `?next=` if there is one. Otherwise they land on the home page, which shows their live sessions and groups.

