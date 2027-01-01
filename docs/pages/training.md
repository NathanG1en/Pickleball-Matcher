# Training and Challenges — `/training`

The Training Hub enables players to practice drills solo or with peers, track personal bests across five standardized tracking formats, and participate in weekly training plans published by their groups. It is completely isolated from competitive game matchmaking and Elo rating calculations.

## Navigation & Access

- **Accessible via Site Navigation:**
  - **Desktop:** The center top navigation bar features a direct **Training** pill link placed after **Players**.
  - **Mobile:** The fixed 5-tab bottom navigation bar includes **Training** as a core destination between **Players** and **Profile**. Scrolling past the top header on `/training` or `/training/drills/[challengeId]` reveals a slim contextual top bar with the hub/group/drill title (tap to scroll to top), a compact Back button when viewing a group plan or drill detail, and a lime `+` button (`HeaderRecordDrillButton`) on `/training` that opens the bottom sheet for recording drill attempts.
- **Practice Profile Links:** Each skill on the **Practice Profile** card (under **Your Training**) links to `/training?category=[skill]`, switching straight to the **Drill Library** tab filtered to that skill. When no drills are logged yet (or none in the last 30 days), the focus suggestion's **View Drills** button links to `/training?tab=library` to open the **Drill Library** tab.
- **Group Dashboard Links:** Group dashboards (`/g/[groupId]`) feature a **Weekly Training** card linking directly to `/training?group=[groupId]` with pre-filtered context.
- **Save Failures:** If saving fails on the server (logging, editing or undoing an attempt, changing a training week or its targets, publishing a plan, or answering a partner request), the control shows a short message such as "Unable to save this result." in its usual error spot instead of leaving the page. Database details are never shown.

## Page Order & Tabs

`/training` is divided into two tabs via `TrainingHubTabs`:
- **Your Training (default tab):** Shows any pending **Partner Drill Requests** first (when present), then the always-expanded **Practice Profile** card at the top (`X/6 skills practiced`, weekly streak + total XP, 30-day **Practice Balance** hexagon, Relly mascot with a coaching tip speech bubble, and a 3×2 grid of 4-segment skill health bars linking to `/training?category=[skill]`), then **Training Plan** (`PersonalTrainingPlanCard` with free-floating XP progress), then any active group plans, then the zoomed-in **This Week** calendar card (with a **Calendar ↗** pop-out to the full monthly calendar).
- **Drill Library (`?tab=library`, or auto-selected when `?category=`, `?level=`, `?q=`, or `?format=` is present):** Shows the **Drill Library** search, category/skill-level/format filters, and drill cards. Clicking any drill card body opens the **Drill Drawer** pop-out (`DrillPreviewDrawer`) for that drill.

## Partner Drill Requests — `/training`

When another player records a partner drill with you selected (`status = 'pending'`), a **Partner Drill Requests** card appears at the top of `/training`:
- Shows the drill title, practice date, who recorded it, your recorded score (and their score if different), and any notes.
- **Accept:** Marks the participant record as accepted (`status = 'accepted'`), adding the attempt and your score to your training history, calendar, and personal bests.
- **Reject:** Marks the participant record as rejected (`status = 'rejected'`), dismissing the request without adding it to your training history or stats.

## This Week & Full Training Calendar

Signed-in players see a zoomed-in **This Week** calendar card directly on `/training`, with a **Calendar ↗** button to pop out the full monthly calendar view:
- **Zoomed-In Weekly Strip:** Shows the current Sunday–Saturday week (`S M T W T F S`) with circular day buttons (lime filled with black border when selected, white bordered ring on today) and a flame icon (`FlameIcon`) under each day with logged drills.
- **Pop-Out Full Calendar (`Calendar ↗`):** Opens a `BottomSheet` (centered modal on desktop) displaying:
  - **Monthly Consistency Highlights:** A 4-metric summary (`Active Days`, `Drills Logged`, `Personal Bests`, and `Current Streak` with `FlameIcon`).
  - **Month Stepper Controls:** Browse historical months with `←` / `→` buttons and a **Today** quick-jump button.
  - **7-Column Calendar Matrix:** Full Sunday-through-Saturday month grid with mobile intensity bars, desktop attempt count bubbles, and golden personal best dots.
  - **Day Activity Inspector:** Shared day feed below both the weekly strip and the full calendar showing the short selected date heading (e.g. `THU, DEC 31`), a **+ Log Drill** button (for today or past dates) that opens a `BottomSheet` from the card (or expands inline inside the full calendar modal to avoid nested sheets) with a drill selector and the compact drawer logger pre-filled with the selected date, and editable attempt rows (including accepted partner attempts) with podium medals.
- **Signed-Out State:** Signed-out visitors see a preview card describing daily consistency tracking, personal bests, and streak logging with a direct link to sign in.

## Training Plan & Past Weeks — `/training`

Signed-in players always have a default training plan ready on `/training` for the current week, eliminating any requirement to "create plan" to get started:
- **Header & Week Navigation:** Top row pairs a 38px neon-lime target icon on the left with a two-line stack beside it—**TRAINING PLAN** (or custom title) in bold uppercase display type above a compact, borderless `‹ Jan 3 – 9 ›` week switcher flush left under the title (with a **Current Week →** return button when viewing another week)—and a shared secondary **Edit** `Button` aligned to the top right. Switching weeks updates the card in place (and syncs `?year=&week=` via `history.replaceState`) without refreshing or scrolling the page. No "Past Weeks" footer is shown at the bottom of the card.
- **Chunky Progress Bar & Tappable XP Breakdown:** Directly below the header, a chunky (16–18px) 2px-bordered pill progress bar fills smoothly in `#CCFF00` on a light grey (`bg-neutral-100`) track, paired on the right with the completion count (`0/2`) and a tappable bordered XP badge (`⚡ 0 XP ⓘ` / `⚡ +120 XP ⓘ`). Tapping the XP badge opens a compact light grey (`bg-neutral-100`) inline 2×2 **How XP Works** drawer with a smooth reveal animation directly below the bar (`Log a drill +10 XP`, `Daily bonus +5 XP`, `Hit target +15 XP`, `New PB +25 XP`).
- **Quest Rows & XP Display:** Drills render directly in the shared `DividedList` / `DividedListRow` component (flat hairline-divided rows with consistent 14–16px vertical padding and no nested drop-shadowed sub-cards), each with a single checkbox on the left (empty 2px black outline when unlogged; filled `#CCFF00` with a black checkmark when logged). Unlogged drills show a two-line stack on the right (`⚡ +10 XP` above muted `+bonus`); logged drills show a dark green target icon inline beside the drill title when the target was hit (plus a gold PB medal when a PB was set) and the actual earned XP on the right in crisp display type (`⚡ +65 XP`). Tapping any row opens the Drill Drawer to log an attempt and immediately updates progress, earned XP, and completion state.
- **Default Empty State:** When empty, displays **No drills in this week yet** with a **+ Pick Focus Drills** primary button and an optional **Copy Last Week** button when a prior training week has drills.
- **Pick Focus Drills Sheet / Modal (`Edit`):** Tapping **Edit** (or **+ Pick Focus Drills**) opens a `BottomSheet` on mobile and a centered modal on desktop (`pick-focus-drills-sheet`):
  - Header with **Pick Focus Drills**, live `{N} / 6` count badge, the target week ("Week of [Sunday Date]"), and the sheet close button.
  - Search input (`Search drills...`) and horizontally scrollable category filter pills matching the library's skill categories (`All Drills`, `Dinking`, `Third Shot`, `Serving`, `Volleys`, `Resets`, `Strategy`).
  - Scrollable drill rows: drills already in the week highlight with a soft lime tint and a circular lime checkmark button (tap to remove); available drills show a white row with a circular `+` button (tap to add, up to 6 drills per week).
- **Participant Format Restrictions:** Group drills (`participantFormat === "group"`) cannot be added to an individual training week. In the drill library, group drills display a dedicated **Group Drill** badge instead of "+ Add to Week", and are omitted from individual week selectors. Individual training weeks support individual and partner drills.
- **Training Weeks:** A training week runs Sunday through Saturday. An attempt counts toward a training week when it is recorded between that Sunday at 00:00 and the next Sunday at 00:00 (server time).
- **Drill Drawer (Score Entry & History):** Tapping a drill in the personal training week, group weekly plan, or drill library opens a bottom-sheet drawer with decisive left/right swipe switching, a pinned bottom `X of Y` counter with previous/next buttons (always visible without scrolling), a circular **`?` help toggle** beside the close button (revealing the **How to practice** bullet card with recommended duration and a lime **▶ Watch Demo** YouTube button when available), and two tabs:
  - **Log Attempt (default tab):** Shows the metric label with inline `Last: … · PB: …` context, a full-width chunky `− | value | +` stepper (or accuracy presets / courtside **Live tally** mode for accuracy drills, plus a built-in **Stopwatch** for timed drills), an inline optional controls row with a compact **`Today` date toggle** (`CalendarIcon` + `PencilIcon`, expanding the date picker on demand), a lightweight **`+ Add partner`** trigger (for partner drills when roster players are available; tapping expands a single 2px bordered Partner card above the date/note controls with a tinted top row featuring a searchable partner picker + `×` clear button and a white bottom row with the drill unit label and compact `− | 0 | +` score stepper), and **`+ Add note` / `− Hide note`**, followed by a full-width lime **Save Attempt** CTA. After saving, the drawer transitions into a celebrating Relly view (keeping only the drill title, close button, and bottom carousel) with earned XP and a lime **Record Another Attempt** button.
  - **History tab:** When empty, displays a muted medal, **No attempts logged yet.**, **Your first score sets your starting point.**, a lime **Log First Attempt** button that switches to the Log Attempt tab, and a **View Full History →** link to `/training/drills/[challengeId]`. When populated, shows an inline **Personal Best** header, the shared `AttemptList` (built on `DividedList` / `DividedListRow`) for up to 5 recent attempts (with large display values, PB medal, circular lime `TargetIcon` stamp + soft green highlight on target-hit rows, side-by-side **Edit** and **Delete** controls, concise partner scores like `w/ Name: 8`, and notes), and a full-width lime **View Full History →** CTA.
- **Add and Remove from the Library:** In the Drill Library below, every eligible drill card provides a one-click **+ Add to Week** button to append drills to the current training week. Once in the week, the button transforms into an active **In Week ✓** toggle that can be clicked directly to remove the drill.

## Group Weekly Training Plans Under Personal Plan

When a viewer belongs to one or more groups that have an active weekly training plan:
- Each group plan appears directly underneath the player's personal training plan on the main Training Hub (`/training`).
- **Prominent Group Name & Subtle Badge:** Each group card features the group name prominently with a subtle badge showing the plan title, avoiding nested cards. A "X of Y drills practiced" progress bar shows the viewer's own progress.
- **Vertical Drill List:** Individual drills are presented as a clean vertical list separated by subtle dividers, showing weekly attempt counts. Tapping any drill opens the **Drill Drawer** directly to **Log Attempt** and **History**.
- **Open Group Drills:** Each card links to **Open Group Drills →** (`/training?group=[groupId]`) to practice that week's group drills with full drill cards. Organizers also see **Edit Group Plan**.

## Group Weekly Drills View — `/training?group=[groupId]`

When navigating to a group's plan (via "Practice Weekly Drills →" on the group dashboard or "Open Group Drills →" on a group plan card):
- **Access Control:** Private groups restrict `/training?group=[groupId]` and group-scoped drills to group members and organizers (redirecting signed-out visitors to sign in and signed-in outsiders to `/training`). Recording a group training result also requires membership or organizer status in that group.
- **Dedicated Drill Spot & Group Progress:** The page focuses on that specific week's drills assigned to the group, showing group progress %, coach focus notes, and completions across group members.
- **Participant Format Restrictions:** Individual drills (`participantFormat === "individual"`) cannot be added to a group plan. Group plans support group and partner drills.
- **Header:** **Weekly Training** with the group name beneath it.
- **Group Training Banner:** Displays "Week of [Sunday Date]", the plan's custom title (or **This Week's Drills** when the title is auto-generated), coach focus notes/tips, and a "X of Y drills practiced" progress bar for the viewer. Organizers see **Edit Plan**.
- **Custom Drill Goals & Benchmarks:** Each challenge card displays custom target benchmarks and notes configured for that drill in the weekly plan. Custom benchmarks are used when assessing target achievements for group members.
- **Focused Filtering:** Category filter pills dynamically adapt to only display categories present in the current weekly plan (plus "All Plan Drills").
- **Clean Context:** Suppresses the personal training plan card, other group banners, and the all-time practice totals while practicing the group's weekly drills.
- **Navigation:** Header includes quick links to return to the group dashboard (`← Back to Group`) and, when a plan is published, to the general drill library (`Browse All Drills`). Organizers have a direct `Edit Plan` shortcut.
- **Empty State:** If no weekly plan has been published for the target week, a helpful empty state explains this and gives organizers a single-click action to create one, plus **Browse All Drills →**. The category filters are hidden because there are no plan drills to filter.

## Drill Library Search & Filters

The drill library features powerful client-side search and multi-dimensional filtering applied in place without server re-renders:
- **Live Search Input & Filter Button:** A full-width search input with a magnifying glass icon and clear (`✕`) button sits alongside a compact neo-brutalist Filter icon button. The filter button displays an active filter count badge and toggles the collapsible filter panel so filters do not clutter the default view.
- **Collapsible Filter Section:** Tapping the filter icon button reveals the expandable filter panel, housing Skill Category, Skill Level, and Participant Format filter controls, along with a "Reset filters" shortcut. When landing on a pre-filtered view (e.g. from the Practice Profile or a shared `?level=` link), the filter panel automatically opens.
- **Interactive Category Badges:** Tapping the Category badge on any drill card filters the list directly to that category, opening the filter panel if collapsed (and toggles back to All Drills if tapped again).
- **Skill Category Filter Pills:** Category pill controls allow quick filtering across **All Drills** and each category that has drills (**Dinking**, **Third Shot**, **Serving**, **Volleys**, **Resets**, **Strategy**; **Conditioning** appears only once it has drills).
- **Skill Level Filters:** Skill level pill buttons allow filtering drills tailored to a player's level: **All Levels**, **Beginner**, **Intermediate**, and **Advanced**. On drill cards and drill headers, skill levels display as compact numeric tiers (**2.0** for Beginner, **3.0** for Intermediate, **4.0** for Advanced, **2.0–3.0**, **3.0–4.0**, or **All Levels**). Searching by either level name (e.g. "beginner", "intermediate", "advanced") or rating ("2.0", "3.0", "4.0") matches drills in both the Drill Library and weekly plan pickers.
- **Participant Format Filters:** Format pill buttons allow filtering by drill structure: **All Formats**, **Solo** (individual), **Partner**, and **Group**.
- **Active Filter Counter & Clear All:** Displays live result counts (e.g. "Showing X of Y drills") alongside a single-click **Clear all** shortcut whenever search terms or non-default category/level/format filters are active.
- **Instant Filtering with URL Preservation:** Filter and search state is synchronized to the URL (`?q=`, `?category=`, `?level=`, `?format=`) using `history.replaceState`, allowing filtered drill views to be bookmarked or shared while keeping open result loggers intact.
- **Empty State:** When no drills match the active search or filter combination, a helpful message explains the missing match with a one-click button to reset all filters.

## Standardized Drill Library (30 Drills)

The drill library contains 30 standardized drills spanning 6 core skill categories:
- **Dinking & Kitchen Control (6 drills):** Crosscourt Dink Streak, Dink Target Practice, Backhand Dink Challenge, Dink and Speed Up, Dink Under Pressure, Short and Deep Dinks.
- **Third-Shot Drops & Transition (6 drills):** Third-Shot Drop Repetition, Drop and Advance, Third-Shot Drop Placement, Drop vs. Drive Decision, Five-Ball Transition Drill, Return, Drop, and Dink.
- **Resets & Defensive Skills (5 drills):** Reset Master, Transition Zone Resets, Reset Under Pressure, Block and Counter, Defensive Footwork.
- **Volleys & Hand Speed (5 drills):** Volley Rally Challenge, Hand Speed Battle, Body Bag Defense, Attack and Counter, Alternating Volley Targets.
- **Serving & Returning (4 drills):** Deep Serve Challenge, Serve Placement Challenge, Deep Return Challenge, Return Placement Challenge.
- **Doubles Strategy & Point Construction (4 drills):** Seven-Shot Patience, Skinny Singles, Attack vs. Defense, Situational Doubles.

## Challenge Cards in Drill Library

Each drill in the library is presented in a compact cream card (`rounded-2xl`, `border-2 border-black`) focused on quick scanning and opening the **Drill Drawer** for logging, instructions, and recent history:
- **Card Pop-Out:** Clicking anywhere on the card body or the bottom **+ Log Attempt** button opens the **Drill Drawer** pop-out (`DrillPreviewDrawer`) with **Log Attempt** and **History** tabs and swipeable/stepper navigation across the visible library drills.
- **Top Row:** Bold uppercase drill title linking to `/training/drills/[challengeId]` on the left and the **+ Add to Week** / **In Week ✓** pill button (or **Group Drill** badge) anchored at the top right.
- **Metadata Row:** Directly below the title, a clean inline `Category • Skill Level` line (e.g. `Dinking • 3.0–4.0`) where the category filters the library in place and the skill level shows compact numeric tiers (**2.0**, **3.0**, **4.0**, **2.0–3.0**, **3.0–4.0**, or **All Levels**). Drill descriptions are omitted from the card since full instructions live in the **Drill Drawer**.
- **Target & Best Split Box:** A single bordered `rounded-2xl` inset box split into two columns:
  - **Target (left):** Soft lime tint displaying the drill's target benchmark (or custom group goal) with large display numerals and an inline pencil control to edit personal targets in place.
  - **Best (right):** White surface displaying the **PB** pickleball medal (grayscale until an attempt is logged) and the lifetime personal best (or `—` before any attempts).
- **Recent Attempts Strip:** Attached to the bottom of the split box once at least one attempt exists, showing up to 3 compact recent attempt chips and an **All (N) ↗** link to the full drill page (`/training/drills/[challengeId]`). Attempts that meet or exceed the drill's target are highlighted in bright lime without checkmarks; other attempts appear on white.
- **About & Watch Row:** Below the stats box, an **About this drill** disclosure expands the drill's instructions and recommended duration in place. When the drill has a linked YouTube video (`videoUrl`), a pill-shaped **▶ Watch** link appears on the right to open the video in a new tab.
- **Result Recording Locations:** Signed-in players (or group members) can record attempts by tapping any drill card or its **+ Log Attempt** button (opening the Drill Drawer), from their training week or group weekly plan (`PersonalTrainingPlanCard` and `GroupWeeklyPlanCard`), from **Training Activity** (**+ Log Drill**), or via `/training/drills/[challengeId]`. Recording an individual or partner drill outside a group plan automatically adds that drill to the corresponding week's **My Training Week** (up to 6 drills).

## Drill History — `/training/drills/[challengeId]`

Opened from **View Full History →** in the Drill Drawer, **All (N) ↗** on a drill card, or a calendar attempt link. Group context (`?group=[groupId]`) is kept so roster guests can view their own history and choose partners.
- **Header:** Back button (**Training**), bold uppercase drill title, and the **Category · Level** subtitle directly underneath (no `History` label).
- **Summary & Trend Card:**
  - **0 attempts:** Centered empty state (**No attempts logged yet.**, **Your first result becomes your starting point.**) with a full-width lime **+ Record Attempt** button.
  - **1+ attempts:** 3-column stat bar (**Latest** | **PB** with medal beside the label | **Attempts**), followed by always-accessible **Last 90 days** / **All time** pill toggles (so older attempts remain reachable even when none were logged in the last 90 days) and the **Trend chart** once 2+ practice days exist (soft lime area fill, latest dark callout pill, dashed target line with `Target: N` tag). With only 1 practice day, a dashed callout reads **Log on another day to unlock your trend chart.** A full-width lime **+ Record Attempt** button at the bottom of the card expands the same compact logger layout used in the drill bottom sheet (chunky stepper, `Today` date toggle, `+ Add note` toggle, and full-width lime **Save Attempt**).
- **Attempts List (`AttemptList` / `DividedList`):** Heading **Attempts** with `{shown} of {total} total` (or `{total} total`) on the right, showing up to 5 attempts initially with a `ShowMoreToggle` button when more exist. Each row displays the large display value, podium medal (**PB**, **2**, **3**), a circular lime `TargetIcon` stamp and soft green row highlight when the attempt met or exceeded the target, date, partner name(s), quoted notes, and inline **Edit** / two-step **Delete** controls.
- **Signed out:** Shows a sign-in prompt that returns to the same history page.

## Create Weekly Plan (Organizers) — `/g/[groupId]/training/plan/new`

Accessible to group hosts and organizers from the group dashboard:
- **Fields:** Plan title, target week dropdown formatted as "Week of [Sunday Date]" (defaults to current Sunday week), and optional coach notes/tips.
- **Category-Filtered Drill Picker:** Search and filter drills with live text search, category pills, and interactive badges with active selection counts. Select 1 to 6 challenges from the system and group drill library.
- **Publishing & Contextual Cancel:** Instantly activates the plan for the group, updating the group dashboard card and member training hub. Cancelling or publishing returns the organizer to their originating context: returning to `/training` (or `/training?group=[groupId]`) when initiated from the Training Hub, or back to `/g/[groupId]` when opened from the group dashboard.

## Mobile-First Responsive Design

- **Touch-Friendly Controls:** Steppers and action buttons enforce 44px minimum touch targets (`min-h-[44px]` / `h-11`) with `touch-manipulation` to eliminate mobile tap delays.
- **iOS Safari Optimization:** All form text inputs, number fields, and selectors enforce a minimum 16px font size to prevent automatic browser zoom on mobile viewports.
- **Zero Horizontal Scrolling:** Category filter pills and card contents wrap cleanly within the mobile viewport width so that all drills, controls, and weekly goals are immediately visible without any left-or-right horizontal scrolling.
- **Unified Desktop Max Width:** The training hub aligns with the hub container (`max-w-xl md:max-w-3xl lg:max-w-5xl xl:max-w-6xl mx-auto`, `p-4 sm:p-6 lg:p-8`) and a 2-column drill grid (`sm:grid-cols-2`), matching the layout proportions of the Groups and Players pages.
- **Safe Area Bottom Navigation Clearance:** The page maintains ample bottom padding (`pb-28`) ensuring all cards and action buttons remain fully visible above the fixed mobile bottom navigation bar and home indicator.

## Visual Styling & Design System
- **Cream Cards & White Controls**: Top-level cards (`Practice Profile`, `Training Plan`, `This Week`, `Personal Bests`, `Drill Filter`, and `Weekly Training` banner) use warm cream (`#FFFDF7`), `rounded-2xl`, and crisp 2px borders (`border-2 border-black`) without drop shadows, while interactive controls, filter chips, and nested boxes use pure white (`#FFFFFF`).
- **Segmented Tabs (`SegmentedTabs`)**: `TrainingHubTabs` and the drill attempt drawer use the shared `<SegmentedTabs>` primitive (white `rounded-2xl border-2 border-black` container without outer dropshadow, with a lime `bg-[#ccff00] border-2 border-black` active tab), matching the Invite toggle in Create Poll.
- **Interactive Element Shadows**: Offset drop shadows (`shadow-[2px_2px_0px_0px_#000]` or `shadow-[3px_3px_0px_0px_#000]`) are reserved exclusively for interactive elements like action buttons and clickable links. Non-clickable containers and cards omit drop shadows.

