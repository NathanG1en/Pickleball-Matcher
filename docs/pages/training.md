# Training and Challenges — `/training`

The Training Hub enables players to practice drills solo or with peers, track personal bests across five standardized tracking formats, and participate in weekly training plans published by their groups. It is completely isolated from competitive game matchmaking and Elo rating calculations.

## Navigation & Access

- **Accessible via Site Navigation:**
  - **Desktop:** The center top navigation bar features a direct **Training** pill link placed after **Players**.
  - **Mobile:** The fixed 5-tab bottom navigation bar includes **Training** as a core destination between **Players** and **Profile**. Scrolling past the top header on `/training` or `/training/drills/[challengeId]` reveals a slim contextual top bar with the hub/group/drill title (tap to scroll to top), a compact Back button when viewing a group plan or drill detail, and a weekly plan completion pill (`completed/total`) when a plan is active.
- **Practice Profile Links:** Each skill on the **Practice Profile** card (under **Your Training**) links to `/training?category=[skill]`, switching straight to the **Drill Library** tab filtered to that skill. When no drills are logged yet (or none in the last 30 days), the focus suggestion's **View Drills** button links to `/training?tab=library` to open the **Drill Library** tab.
- **Group Dashboard Links:** Group dashboards (`/g/[groupId]`) feature a **Weekly Training** card linking directly to `/training?group=[groupId]` with pre-filtered context.
- **Save Failures:** If saving fails on the server (logging, editing or undoing an attempt, changing a training week or its targets, publishing a plan, or answering a partner request), the control shows a short message such as "Unable to save this result." in its usual error spot instead of leaving the page. Database details are never shown.

## Page Order & Tabs

`/training` is divided into two tabs via `TrainingHubTabs`:
- **Your Training (default tab):** Shows any pending **Partner Drill Requests** first (when present), then **My Training Week** (`PersonalTrainingPlanCard`), then any active group plans, then the collapsed-by-default **Practice Profile** disclosure card (30-day **Practice Balance** hexagon, **Personal Progress** skill bars linking to `/training?category=[skill]`, and focus suggestion), then **All-time practice** totals, then the **Training Activity** calendar and **Activity Details** card.
- **Drill Library (`?tab=library`, or auto-selected when `?category=`, `?level=`, `?q=`, or `?format=` is present):** Shows the **Drill Library** search, category/skill-level/format filters, and drill cards. Clicking any drill card body opens the **Drill Drawer** pop-out (`DrillPreviewDrawer`) for that drill.

## Partner Drill Requests — `/training`

When another player records a partner drill with you selected (`status = 'pending'`), a **Partner Drill Requests** card appears at the top of `/training`:
- Shows the drill title, practice date, who recorded it, your recorded score (and their score if different), and any notes.
- **Accept:** Marks the participant record as accepted (`status = 'accepted'`), adding the attempt and your score to your training history, calendar, and personal bests.
- **Reject:** Marks the participant record as rejected (`status = 'rejected'`), dismissing the request without adding it to your training history or stats.

## Training Activity Calendar (Strava-Inspired)

Signed-in players have a Strava-inspired Training Activity Calendar directly on `/training` to visualize daily consistency, track practice volume, and inspect workout history:
- **Monthly Consistency Highlights:** Above the calendar matrix, a 4-metric summary arranged in a compact 2x2 grid highlights performance for the viewed month:
  - **Active Days:** Count of unique days with recorded drill attempts during the month.
  - **Drills Logged:** Total volume of drill attempts completed during the month.
  - **Personal Bests:** Count of personal best breakthroughs smashed during the month.
  - **Current Streak:** Consecutive Sunday–Saturday weeks with practice activity (with flame indicator).
- **Month Stepper Controls:** Allows browsing historical months with `←` and `→` navigation buttons, alongside a **Today** quick-jump button that immediately returns to the current month and selects today's date.
- **7-Column Calendar Matrix:** Standard Sunday-through-Saturday grid displaying every day of the month:
  - Days outside the current month are softly muted.
  - **Mobile Week Rows:** On mobile screens, days are arranged in clean horizontal week rows separated by subtle dividers (Apple Calendar style) instead of individual boxed tiles, with a circular ring around today's date, a filled `#ccff00` circle with black border on the selected date number, and a small color-coded bar underneath active dates indicating drill volume (`#ccff00` lime for 1 drill, `#65a30d` green for 2–3 drills, black for 4+ drills).
  - **Desktop Activity Tiles:** On `sm+` screens, each date sits in a rounded tile with a black circular count bubble showing the number of drill attempts logged that day and a `#ccff00` selected-tile highlight.
  - **Personal Best Badges:** A golden dot marks calendar dates where a personal best was achieved.
  - **Selected Date State:** Tapping any day updates the activity inspector below.
- **Day Activity Inspector:** Directly below the calendar (separated by a subtle divider without a nested black border), inspecting a selected date shows:
  - Formatted date heading (e.g. "Wednesday, Nov 25, 2026") on the same row as the **+ Log Drill** button (for today or any past date), with a link to that week's training week with drill completion progress (e.g. "Training Week (4/5 drills) →") below when present.
  - Compact list of all drill attempts logged on that day, including drill title (linking to the drill's history), matching pickleball podium medals (**PB**, **2**, **3**) for top-3 results, formatted score/metric value, local time of day, linked partner name(s), any player notes, and an inline **Edit** control for attempts owned by the player.
  - Simple empty-day notice ("No training drills logged on [date].") when no training was logged on the selected date.
- **Signed-Out State:** Signed-out visitors see a preview card describing daily consistency tracking, personal bests, and streak logging with a direct link to sign in.

## My Training Week & Past Weeks — `/training`

Signed-in players always have a default training week ready on `/training` for the current week, eliminating any requirement to "create plan" to get started:
- **Header & Week Navigation:** Top row shows the target icon badge, title (**My Training Week** or **Past Training Week**, or custom title), and an **Edit** button on the right. The sub-row shows "Week of [Sunday Date]" on the left (with an inline **Current Week →** return link directly beneath it when viewing a past week) and compact `<` / `>` week stepper buttons pinned on the right. No "Past Weeks" footer is shown at the bottom of the card.
- **Inline Progress Bar:** Directly below the week row, a horizontal progress bar fills in lime with `X / Y practiced` aligned to the right.
- **Drill Cards:** Each drill renders as an individual white `rounded-2xl` card inside the cream container, showing a practice checkbox indicator, drill title, attempt count badge, target line, and right chevron (tapping opens the Drill Drawer).
- **Default Empty State:** When empty, displays **No drills in this week yet** with a **+ Pick Focus Drills** primary button, an optional **Copy Last Week** button when a prior training week has drills, and a **Focus suggestion** shortcut (derived from the player's 30-day Practice Profile) that opens the picker pre-filtered to the suggested skill category.
- **Pick Focus Drills Sheet / Modal (`Edit`):** Tapping **Edit** (or **+ Pick Focus Drills**) opens a `BottomSheet` on mobile and a centered modal on desktop (`pick-focus-drills-sheet`):
  - Header with **Pick Focus Drills**, live `{N} / 6` count badge, the target week ("Week of [Sunday Date]"), and the sheet close button.
  - Search input (`Search drills...`) and horizontally scrollable category filter pills matching the library's skill categories (`All Drills`, `Dinking`, `Third Shot`, `Serving`, `Volleys`, `Resets`, `Strategy`).
  - Scrollable drill rows: drills already in the week highlight with a soft lime tint and a circular lime checkmark button (tap to remove); available drills show a white row with a circular `+` button (tap to add, up to 6 drills per week).
- **Participant Format Restrictions:** Group drills (`participantFormat === "group"`) cannot be added to an individual training week. In the drill library, group drills display a dedicated **Group Drill** badge instead of "+ Add to Week", and are omitted from individual week selectors. Individual training weeks support individual and partner drills.
- **Training Weeks:** A training week runs Sunday through Saturday. An attempt counts toward a training week when it is recorded between that Sunday at 00:00 and the next Sunday at 00:00 (server time).
- **Drill Drawer (Score Entry & History):** Tapping a drill in the personal training week, group weekly plan, or drill library opens a bottom-sheet drawer with decisive left/right swipe switching, a pinned bottom `X of Y` counter with previous/next buttons (always visible without scrolling), a collapsible **How to practice** instructions disclosure (with recommended duration when present), and two tabs:
  - **Log Attempt (default tab):** Shows an inline **Last** & **PB** context strip when prior results exist, then renders the score entry form with `Record <units>` (or `Points Won` / `Games Won`), 1-increment `+`/`-` steppers, quick-tap attempt presets (`10`, `20`, `25`, `50`) plus a courtside **Live tally** (`+1 Made` / `+1 Missed`) mode for accuracy drills, a built-in **Stopwatch** (`Start Timer` / `Stop` / `Reset`) that fills the duration field for timed drills, **Practice Date** picker (allowing logging on today or any past date), partner linking for partner drills (`participantFormat === "partner"`) with a dedicated input for the partner's own score/points when a partner is selected (defaulting to `0`), and multi-attempt support within the same session (`Save Attempt` → `Save Another Attempt`).
  - **History tab:** Displays **Personal Best**, up to 5 **Recent Results** (with dates, linked partner names, notes, and inline **Edit** controls that support updating or deleting the attempt — and on partner-logged attempts, updating your own score without changing your partner's), and a **View Full History →** link.
- **Add and Remove from the Library:** In the Drill Library below, every eligible drill card provides a one-click **+ Add to Week** button to append drills to the current training week. Once in the week, the button transforms into an active **In Week ✓** toggle that can be clicked directly to remove the drill.

## Group Weekly Training Plans Under Personal Plan

When a viewer belongs to one or more groups that have an active weekly training plan:
- Each group plan appears directly underneath the player's personal training plan on the main Training Hub (`/training`).
- **Prominent Group Name & Subtle Badge:** Each group card features the group name prominently with a subtle badge showing the plan title, avoiding nested cards. A "X of Y drills practiced" progress bar shows the viewer's own progress.
- **Vertical Drill List:** Individual drills are presented as a clean vertical list separated by subtle dividers, showing weekly attempt counts. Tapping any drill opens the **Drill Drawer** directly to **Log Attempt** and **History**.
- **Open Group Drills:** Each card links to **Open Group Drills →** (`/training?group=[groupId]`) to practice that week's group drills with full drill cards. Organizers also see **Edit Group Plan**.

## Group Weekly Drills View — `/training?group=[groupId]`

When navigating to a group's plan (via "Practice Weekly Drills →" on the group dashboard or "Open Group Drills →" on a group plan card):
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

Opened from **History** on a drill card's personal best row or from the logger's "Last time" line. Group context (`?group=[groupId]`) is kept so roster guests can view their own history and choose partners (signed-in players can also choose partners from any of their group rosters).
- **Headline:** Latest result (with the accuracy breakdown when relevant) and personal best, followed by a plain-language summary that compares the best result on the first and most recent practice days in the range using the drill's own metric and units (e.g. "Up 15 percentage points since Nov 3 (65% → 80%).", "3.2s faster since Nov 10 (31s → 27.8s)."). A single practice day reads "Starting point: 65% on Nov 15."
- **Activity line:** Neutral gap copy ("Last logged 9 days ago") plus attempt and day counts for the range.
- **Date range:** **Last 90 days** (default) or **All time** (`?range=all`). If nothing falls in the last 90 days the headline says so and **All time** shows older results.
- **Trend chart:** Shown once there are two or more practice days. Plots the best result per day on a date-scaled axis (gaps between sessions are visible), labels the first and last dates and the value range, and draws the drill's target benchmark as a dashed "Target" line. Timed drills are captioned "lower is better". The chart has an accessible text summary.
- **Record from history:** The standard result logger (with Last time and Undo) sits below the summary; saving or undoing refreshes the headline, chart, and list.
- **Personal Bests:** A card listing the player's top three results for the drill (all time, regardless of the date range). Ties go to whichever attempt reached the result first.
  - **#1 (open by default):** a lime pickleball medal marked **PB** with yellow sun rays, the result as a large value with a supporting line (e.g. "42" / "dinks", "80%" / "16 of 20 drops", "27.8s" / "seconds"), then a divider, the attempt's note as a bold title (if any), and the local date and time (e.g. "Wed, Nov 25, 2026 at 2:39 PM").
  - **#2 and #3 (collapsed):** silver and bronze pickleball medals marked **2** and **3** with the value and supporting line; tapping a row expands the same note and date details.
  - A chevron on each entry opens or closes it. Expanded entries the player logged themselves include the two-step **Delete**.
- **Attempts list:** Newest first, with value, weekday and date, linked partner name(s) when recorded, and notes. The three podium attempts carry small matching pickleball medals (**PB**, **2**, **3**). Attempts the player logged themselves have both an inline **Edit** control (to update score, practice date, or notes) and a two-step **Delete** (Delete → Delete / Keep) for correcting mistakes; on failure an error and **Retry delete** are shown. Accepted partner-logged attempts allow the partner to edit their own score (without changing the logger's score) or remove their participation.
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
- **Cream Cards & White Controls**: Top-level cards (`All-time practice`, `Personal Training Plan`, `Training Activity`, `Personal Bests`, `Drill Filter`, and `Weekly Training` banner) use warm cream (`#FFFDF7`), `rounded-2xl`, and crisp 2px borders (`border-2 border-black`) without drop shadows, while interactive controls, filter chips, and nested boxes use pure white (`#FFFFFF`).
- **Segmented Tabs (`SegmentedTabs`)**: `TrainingHubTabs` and the drill attempt drawer use the shared `<SegmentedTabs>` primitive (white `rounded-2xl border-2 border-black` container without outer dropshadow, with a lime `bg-[#ccff00] border-2 border-black` active tab), matching the Invite toggle in Create Poll.
- **Interactive Element Shadows**: Offset drop shadows (`shadow-[2px_2px_0px_0px_#000]` or `shadow-[3px_3px_0px_0px_#000]`) are reserved exclusively for interactive elements like action buttons and clickable links. Non-clickable containers and cards omit drop shadows.

