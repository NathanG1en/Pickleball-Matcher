# Session pages

For how ratings and pairings are calculated, see [elo-rating-system.md](../elo-rating-system.md).

## Start a session — `/g/[groupId]/sessions/new`

A short wizard for organizers with calm, readable typography. Headings and cards use natural casing and balanced density so titles do not compete with controls or content. A badge in the top-right shows progress. The total number of steps depends on the format, so it isn't shown until a format is chosen.

1. **Choose Session Format.** Badge: “Step 1 · Format”. Two cards:
   - **Normal Session** (`select-normal-session-button`): algorithmic pairings, balanced court assignments with sit-out rotation, and synchronized rounds.
   - **Open Play** (`select-open-play-button`): flexible games that players can join, leave, and log at any time. Clicking **Start Open Play →** creates and opens the Open Play session immediately without a second setup screen.
   - Each card is just its title, description, feature list and a black action button; the two choices are styled the same so neither looks preselected. There are no extra label pills on the cards.
   - **Back to Group** returns to the dashboard.
2. **Normal: Start Matchmaking.** Badge: “Step 2 of 3”. The **Courts** panel shows **Quick Presets** cards matching the **Adjust Courts** math-expression layout, an **Active Courts** `-` / `+` stepper, and flat individual court rows (`Court 1`, `4 players · 2v2` dropdown). If court spots exceed selected players or fewer than 2 players are selected, a red error banner appears directly above the full-width sticky bottom action row (no banner is shown when capacity is valid). On the right, **Attendance** lets you choose who is playing (`0 players` by default; tap individual players or **Select All**); selected players are white cards with a black border and `2px` shadow, and the lime **Continue to Pairings** button is the only lime element in the step. **Change Format** goes back to step 1, and **Continue to Pairings** moves on.
3. **Normal: Stay Together Pairings.** Badge: “Step 3 of 3”. Optionally keep pairs of friends together as partners, then **Start Session** (`start-session-button`). **Back to Players** returns to step 2.

If starting fails, an error appears and the organizer stays on the current step.

## Live session — `/g/[groupId]/sessions/[sessionId]`

### What players see

Players (members who are not organizers) get a read-only view of the session.

- **Who can open it:** members of the group.
  - A signed-out visitor opening a session link goes to sign in. The sign-in page names the group and offers **Not in this group yet? Join as a guest**.
  - A signed-in non-member goes to the group's join page. After joining, they continue straight to the session.
- **Heading home early:** below the courts, players checked in to a live session see "Heading home early?" with **I'm leaving after this round**.
  - Tapping it keeps them in their current game but leaves them out of every later round. The card then reads "You're out from Round N".
  - **I'm staying** undoes it.
  - Guests can use it from the device they joined on.

- **Before a round starts:** "Waiting for Next Round".
- **Live updates:** while the tab is visible, the page checks every 5 seconds whether the session has changed. It also checks straight away when the tab comes back into view, the window regains focus, or the device reconnects. If something changed (a round started or finished, a score was saved or a match cancelled, the round number moved on, or the session ended), the page refreshes itself. No manual reload is needed.
- **"You" card:** once a round is running, a card above the courts shows the viewer's own assignment:
  - **Playing:** "You're on Court N", with their partner (or "Singles"), their opponents, and whether **Your team serves first** or **Opponents serve first** while the match is in play. When the game ends it shows the result from their side, for example "Final · You won 11–8". If the organizer cancels the game, it says so.
  - **Sitting out:** "You're sitting out", with a note that they'll have priority when the next round is made.
  - **Not in this round:** for example, a player who arrived late and isn't checked in. No card is shown.
- **First server:** each active court card tags one team panel with **Serves first**, picked randomly per match without being saved.
- **Team highlight:** the viewer's team is tagged with a black **YOU** label (lime text), while the team serving first is outlined with a `1px` black ring (`Serves first`). Organizers who are playing also get the **YOU** badge without the separate "You" card, keeping their scoring screen compact.

### Games played · rounds sat out

While a session is running, a collapsed **Games played · rounds sat out** panel is available as an expandable section within the sitting out section, for organizers and players alike.
- Opening it lists everyone checked in, plus anyone who has already played or sat. Each person shows the games they played (cancelled games don't count) and the rounds they sat out.
- The people most owed a game are listed first. The viewer's own row is highlighted.

### Proposed lineup (organizers)

Before each round, organizers review a proposed lineup and then tap **Start Round**. Each proposed court card also tags one team with **Serves first**, picked randomly per court without being saved.

- **Stable:** the default lineup for a round is the same on every load. Reloading, the phone locking, a second tab, or a co-organizer's phone all show the same courts and sitters. It changes only when its inputs change: attendance, Stay Together pairs, court settings, or results.
- **Fairness & Nonstandard Matches:** players assigned to a singles or 2-vs-1 match receive a sit credit rather than a full played-game credit for matchmaking fairness accounting, giving them the same next-round priority to play in doubles as a player who physically sat out. Their match appearances remain tracked for match history, stats, and format-repeat prevention, and remain unrated for Elo calculations.
- **Reshuffle and variety:** **Reshuffle** explores a small set of near-best candidate lineups within a tight score tolerance to produce a visibly different valid lineup when a reasonable alternative exists. If no meaningfully different valid alternative exists, the current lineup is preserved and the organizer is informed that no alternative was found. The chosen lineup is remembered on this device until the round starts or the session changes, so a reload keeps the lineup that was read out. Other devices keep showing the default lineup.
- **Manual edits:** moving players by hand is saved on the device, as before.
- **Edit lineup of a started round:** while a round is being played, **Edit Round N Lineup** in the **···** menu sends that round back to setup with the same matchups, so the organizer can move a player with **Manual Edit** and tap **Start Round** again. Pickup games added to the round aren't part of its lineup and are dropped. If no scores are saved and there are no pickup games, it happens straight away. Otherwise it first opens **Edit Round N lineup?**, which names what will be cleared (for example "This round's 1 saved score will be cleared.") — **Keep matchups** / **Edit lineup**. The kept lineup is remembered on this device until the round starts or the session changes, so a reload still shows it.
- **Out-of-date lineups:** starting a round checks the lineup against who is present right now. If someone left (for example, a player tapped "I'm leaving" on their phone) or a present player is missing, the start is refused. The error names who changed, for example "The lineup is out of date: Jordan left". The page then refreshes itself, and the start buttons stay disabled until the updated lineup arrives.
- **Court adjustment modal:** when configured court spots exceed present players (e.g., after someone leaves mid-session), a compact **Adjust Courts** modal opens (bottom sheet on mobile, centered dialog on desktop) showing `N PLAYERS · M COURTS` and `Choose a format`. Each option card displays a prominent format title, a right-aligned resting status (`N resting` or `0 resting`), and a centered, boxless math-expression row of black court player counts (`—` for unused courts) separated by gray `+` signs with gray `Court 1`, `Court 2`, etc. labels underneath. Organizers can tap a card to apply and regenerate immediately, or tap **Custom court setup →** to adjust court count and per-court sizes (`2v2`, `2v1`, `1v1`) inside the modal. Dismissing the modal leaves a full-width red **Adjust Courts** banner (`⚠ X court spots vs. Y present — Z over`) positioned under the session title that stays pinned right underneath the **Pickleball Matchmaker** top navigation bar while scrolling.

### Session scoring (organizers)

Each court is a card (`court-match-N`) with both teams and a score input for each team (“Court N Team M score”). The court grid adapts intentionally to court count and viewport width:
- **1 court:** centered with a focused, readable width rather than leaving an empty right column.
- **2 courts:** balanced 2-column grid with comfortable proportions on wide desktop displays.
- **3+ courts:** responsive 2-to-3 column grid that takes advantage of desktop width without stretching cards excessively.
- **Mobile view:** single-column layout with accessible touch targets and full usability.

- **Compact utility strip:** directly beneath the `ROUND X` header (`+ Add Game` and `Reshuffle` pills), a single slim strip shows `Sitting: None` (or sitting player names) on the left and two inline toggle pills on the right: **Stats** (expands a flat `Player | Played | Sat` table) and **Up Next (R2)** (with a lime indicator dot; expands a `1px`-divided preview of upcoming court pairings with a **Reroll R2** link).
- **Card states & header:** open cards are cream with `2px` black borders and `3px` shadows. Each header shows `COURT X` on the left, with a `✓ Recorded` badge (once scored) and a lightweight red `Cancel` button on the right. Recorded cards switch to an emerald border and pale green fill. Cancelled cards are greyed out and labelled `Cancelled` / `Unrecorded`.
- **Single-row team scoring & auto-save:** each team sits in a single horizontal row inside a borderless pastel zone (`#E8F4FD` soft blue for Team 1, `#FEF7C3` soft yellow for Team 2; outlined with a `1px` ink ring when serving first) with wrapping black player names joined by a gray `&` and an inline `YOU` badge on the left, and a `48px × 36px` numeric score input (`16px` font to prevent iOS zoom) beside a **Win** toggle button (`#FDE047` yellow by default; `#111111` ink with `#ccff00` lime text and **Won** when active) on the right. Entering valid non-tied scores (on blur or short debounce) or tapping **Win** auto-saves the result and highlights the winning team row with a `2px` ink ring, removing the need for per-card `Save Result` buttons.
- **Cancel match:** tapping `Cancel` in the court header opens "Cancel the Court N game?" and spells out what is lost: for a finished game, its score and rating changes; for an unfinished game, that nobody on the court gets a result this round.
- **Tie validation & drafts:** tied scores flag a warning inside the card ("Pickleball matches cannot end in a tie. Change one of the scores.") and block **Save & Start**. Score drafts are kept in the browser tab across reloads.
- **Single-row sticky Round Progress footer:** pinned across the full screen width above the mobile bottom navigation bar, showing `ROUND PROGRESS` + `{N} of {M} done` pill and a concise single-line helper (`Courts 1, 2, 3, 4 need scores` or `All courts ready for Round N+1!`) on the left, and the `40px`-tall primary `Save & Start R{N+1} →` button on the right (muted grey until all active courts have results, then `#ccff00` lime).

### Session settings (organizers & members)

**Session Settings** uses a full-width 4-tab underline navigation (**Attendance**, **Courts**, **Partners**, **Prefs**) with zero horizontal clipping on mobile, flattened sections separated by `1px` dividers, and a sticky footer showing `N present · N courts` and a lime **Done** button:
- **Attendance:** a single-row **Search attendance by name...** input paired with a compact **+ Guest** trigger. Players are split into **Present** and **Not here / Left** as compact single-line rows (`44px` height) with each player's roster avatar/icon (and pin badge), player name, inline rating, and a slim **Present | Left** (or **Not here**) toggle pill. When a player is added during an active round, if no scores or pickup games have been entered yet in that round, closing **Session Settings** automatically returns to matchup confirmation with the existing courts preserved and the newly joined player(s) in **Sitting** (ready to swap in, adjust courts, or **Reshuffle**). If scores have already been entered, the active round stays running and the newly joined player is placed in that round's **Sitting** section (recorded in `round_sits` so they get priority in the next round). If the active round is undone (**Undo Round**, **Edit Round Lineup**, or **Reshuffle**), mid-round attendance timestamps are clamped to the re-opened round so newly added players stay eligible for matchmaking and court sizing.
- **Courts:** pins a green/red live capacity banner directly below the tab bar comparing total court spots against present players (`⚠ N court spots vs. M present — X over` in soft red when mismatched, or `✓ N court spots · X rotating` / `everyone plays` in lime when balanced), followed by **Quick Presets** cards matching the **Adjust Courts** bottom sheet (prominent format title, `N resting` / `0 resting` pill, and centered math-expression court counts with `Court 1`, `Court 2`, etc. labels), an **Active Courts** row (`3p (2v1) & 2p (1v1) are unrated`) with `-` / `+` stepper, and flat individual court rows (`Court 1`, `4 players · 2v2` dropdown).
- **Partners:** equal 50%-width **First Friend** and **Second Friend** dropdowns with a full-width lime **+ Add Pair** button, followed by an unboxed **Partner requests** section with a **Refresh** button and dashed empty state.
- **Prefs:** flat rows separated by `1px` dividers for **Matchup Confirmation**, **First Server Indicator** (which controls whether the **Serves first** label is shown on proposed matchups, active scorecards, and the viewer's "You" card), and **Manual Edit Prompts** (controls whether **Edit Lineup Manually?** and **Start Custom Lineup?** ask for confirmation). For signed-in accounts, all three preferences sync across devices via `player_accounts.ui_preferences` (with `localStorage` as an instant cache and guest fallback).

### Ending a session

- **Colour roles on the live screen:** solid lime (`#C8F82B`) marks only the primary action (**Start Round**, **Enter Scores**, **Save & Start R2**). Secondary header controls (**+ Add Game**, **Manual Edit**) are `rounded-xl` white buttons with crisp black borders. The selected **Balanced / Varied / Wild** option in the inline **Variety** `rounded-xl` bar is black with lime text. Court cards have a `2px` outer border and `3px` hard shadow with a flat header (`COURT X`) and borderless pastel team zones (`#E8F4FD` soft blue for Team 1, `#FEF7C3` soft yellow for Team 2; outlined with a `1px` ink ring when serving first).
- **Live screen controls:** the top of the session page uses a 2-sided layout with `rounded-xl` **Back** on the left and grouped `rounded-xl` **Settings** + **···** overflow menu buttons on the right. The unboxed header matches the completed session summary: an uppercase group eyebrow with a lime status dot sits above the large display session title/date (with inline edit pencil) directly on the dot-grid canvas. Round controls (**+ Add Game**, **Manual Edit**, **Reshuffle**, **Start Round**) are sized for one-handed use courtside, with **Reshuffle** (white) and **Start Round** (lime) pinned side-by-side at equal height in the sticky action bar above the mobile bottom navigation.
- **From the session page:** organizers end the session via **End Session** (red) inside the **···** overflow menu (alongside **Share Session Link**, **Export Results**, **Rename Session**, **Duplicate Session**, **Edit Round Lineup**, **Undo Round**, and **Delete Session**), preventing accidental taps. Tapping **End Session** opens the same **End this session?** dialog as the group dashboard: it says how many games are still in progress and won't be recorded, lists them by court and teams, and warns that a session can't be reopened. **Keep playing** closes it; **End session** discards in-progress score drafts and finalizes the session. The confirmation always appears; there is no option to skip it. Upon confirmation, the session state immediately transitions to completed, disallowing duplicate submissions while navigating.
- **Past rounds on the live screen:** completed rounds appear below the active round in **Past Rounds** using the same flattened `Round N` pill headers and compact white match cards (stacked team rows, lime winning score box, compact time/duration, and `✎` **Edit Result** button, or muted strip for cancelled matches) as the completed session summary.
- **Other confirmations:** reshuffling a round that has already started opens **Reshuffle Round N?** ("Everyone gets new matchups, and any scores entered for this round are cleared." — **Keep matchups** / **Reshuffle**), **Undo Round N** in the **···** menu opens **Undo Round N?** ("This removes Round N and its results, and recalculates everyone's ratings." — **Keep round** / **Undo round**), **Manual Edit** opens **Edit Lineup Manually?** (**Cancel** / **Unlock**) with a **Don't ask me again** checkbox, and starting a manually edited round opens **Start Custom Lineup?** (**Cancel** / **Reset Lineup** / **Confirm & Start**) with a **Don't ask me again** checkbox. All use the app's styled dialog, not the browser's built-in confirm box.
- **After ending:** the organizer remains on the session page, which jumps back to the top and transitions directly to the completed session summary. The top bar keeps **Back** on the left and the **···** action menu on the right. The redundant "Session complete" banner, "Completed" badge, and Settings button are omitted on completed sessions.
- **The summary layout:**
  - **Unboxed Header:** The session title (display heading) with inline edit pencil, group eyebrow with a lime status dot, and high-contrast time/duration subtitle sit directly on the dot-grid canvas without an enclosing container.
  - **Compact 4-Column Stat Bar:** A single crisp horizontal stat strip (`Court(s)`, `Round(s)` — excluding rounds where every game was cancelled, completed `Game(s)` with subtle `N cancelled` subtext when applicable, and `Player(s)`) with singularized labels.
  - **Your Session Rating Spotlight:** Inside the lime-tinted (`#C6F832`) card, the top-right record shows `X wins · Y losses · Z games` (excluding cancelled games). The rating change (`3.438 → 3.401`) sits below with a colored delta pill (`-0.037` soft coral/red or emerald green).
  - **Highlights Carousel:** An unboxed **Highlights** section anchored by a lime-and-black vertical accent bar and game-count subtitle, featuring an Apple-native full-bleed horizontal peek carousel (`84%` card width, `12px` gap, snap scrolling) with soft 2-stop gradient cards (**Nail-Biter** featuring the smallest-margin game—breaking margin ties by highest score first, e.g. `15–13` over `12–10`—with winner-first `def.` copy and an expandable tied-matches drawer beneath the carousel for the remaining tied games, **Most Wins** with player focal point and `W – L · % win rate`, and **Most Partners** with tie badge and Title Case names; cards with more than 2 tied players truncate inline and show a tappable `+X more players ›` link that opens the full list beneath the carousel) and an iOS-style page control below.
  - **Standings Card:** A unified white card (`Standings` with accent bar and player-count subtitle) with Title Case player names on the left and `W – L` pill + win percentage aligned on the right.
  - **Flattened Rounds:** Unboxed **Rounds** section (with accent bar and completed-games/rounds subtitle, excluding all-cancelled rounds from the round count) directly on the dot-grid canvas with dark `Round N` pill anchors and horizontal divider lines, an **All (N) | My Games** segmented filter toggle (for signed-in players; **My Games** excludes cancelled matches), initial 3-round collapse with a **Show All N Rounds** button, compact white match cards (court label left, compact time + duration and `✎` edit icon right, bold winning team with `#C6F832` score box), and muted horizontal strips for cancelled matches (`Court 2 · Pickup — Cancelled`).
  - **Navigation:** Persistent mobile bottom navigation remains visible on session pages with **Groups** highlighted as active, and the page main container reserves `pb-24 md:pb-8` bottom padding to prevent content clipping.

## Open Play Live Session — `/g/[groupId]/sessions/[sessionId]`

Open Play allows participants to check in, self-organize matches, and record results on the fly without rigid round scheduling.

### Recording Games
- **Check-in Requirement:** Players must be checked in to the Open Play session to record games or be selected as participants.
- **Match Types:** Supports Doubles (2v2), Singles (1v1), and 2v1 formats (Singles and 2v1 games are unrated).
- **Winner Selection:** Quick winner selection buttons automatically set the winning team's score to 11.
- **Duplicate Game Prevention:**
  - When submitting a game, if an existing completed game in the session has the exact same players and score (independent of player ordering within teams or which side is designated Team 1 vs Team 2), a confirmation modal appears:
    - **"Same game?"**: Informs the submitter that "A game with these players and score (X–Y) is already in this session."
    - **"IT'S A DUPLICATE"**: Dismisses the modal, clears the score inputs, and notifies the user that the game was already recorded.
    - **"IT'S A NEW GAME"**: Confirms that this was an intentional, separate rematch with the same score and proceeds with recording the new game.

### Match History & Organizer Duplicate Reconciliation
- **Session Games List:** All recorded games appear in **Games Played** using the same flattened section header and compact white match cards (stacked team rows, lime winning score box, compact timestamp, edit pencil, and **Delete** action, or muted strip for deleted games) as the completed session summary.
- **Organizer Duplicate Alerts:**
  - If multiple games in the session have identical participants and scores, organizers and hosts see a visible warning banner on those game cards: `⚠️ Potential duplicate: Matches Game N with the same players and score.`
  - Regular members do not see this alert, keeping their view distraction-free.
  - **Dismiss Warning:** Organizers can tap **Dismiss** on the alert banner to silence the notification for that match pair. Dismissed warnings are remembered in browser storage for that session.
  - **Delete Duplicate:** Organizers can tap **Delete** on any duplicate match to remove it and immediately trigger rating and stats recalculation.
- **Deleting a game:** tapping **Delete** on a game opens **Delete this game?** ("The result is removed from this session and from everyone's stats." — **Keep game** / **Delete game**).
- **Ending Open Play:** the top of the page has a 44px **Back** button on the left and the red **End session** button on the right (for organizers), so organizers can end the session without scrolling past all recorded games. It opens the same **End this session?** dialog as the dashboard ("Players won't be able to log more games. A session can't be reopened after it ends." — **Keep playing** / **End session**).
- **Completed Open Play summary:** mirrors the normal completed session layout—unboxed header (with lime eyebrow dot, display title, and **···** menu in the top-right; no "Completed" badge), 2-column stat bar (`Game(s)`, `Player(s)`), **Your Session** card with `X wins · Y losses · Z games` and the session rating change, the **Highlights** carousel, the **Standings** card, a **Revise Session** button for organizers/hosts that opens a tabbed bottom sheet (**Add Game** | **Players** for **Add Players** and **Checked-in Players** without nested card borders), and flattened **Games Played** match cards on the dot-grid canvas.

