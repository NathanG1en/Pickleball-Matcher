# Training and Challenges — `/training`

The Training Hub enables players to practice drills solo or with peers, track personal bests across five standardized tracking formats, and participate in weekly training plans published by their groups. It is completely isolated from competitive game matchmaking and Elo rating calculations.

## Navigation & Access

- **Accessible via Site Navigation:**
  - **Desktop:** The center top navigation bar features a direct **Training** pill link placed after **Players**.
  - **Mobile:** The fixed 5-tab bottom navigation bar includes **Training** as a core destination between **Players** and **Profile**.
- **Practice Profile Links:** Each skill on the owner's Practice Profile (see [profile.md](profile.md)) links to `/training?category=[skill]`, opening the drill library filtered to that skill.
- **Group Dashboard Links:** Group dashboards (`/g/[groupId]`) feature a **Weekly Training** card linking directly to `/training?group=[groupId]` with pre-filtered context.

## Page Order

`/training` opens on this week's work: the personal weekly plan first, then any group plans, then the **Training Activity Calendar** (Strava-inspired daily log and consistency calendar), then the **All-time practice** totals, then the **Drill Library** (heading, category filters, and drill cards).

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
  - Today's date is marked with a subtle ring indicator.
  - **Strava Activity Bubbles:** Every day with logged practice displays a vibrant `#ccff00` volt circular bubble with black border indicating the number of drill attempts completed that day.
  - **Personal Best Badges:** A golden star dot marks calendar dates where a personal best was achieved.
  - **Selected Date State:** Tapping any day cell highlights it with a black selection ring and updates the activity inspector below.
- **Day Activity Inspector:** Directly below the calendar, inspecting a selected date shows:
  - Formatted date heading (e.g. "Wednesday, Nov 25, 2026") with total attempts badge.
  - Link to that week's personal training plan with drill completion progress (e.g. "Week Plan (4/5 drills) →").
  - List of all drill attempts logged on that day, including drill title (linking to the drill's history), category pill, linked partner name(s) when recorded, formatted score/metric value, celebratory **PB** trophy badge for personal bests, local time of day, and any player notes entered.
  - Empty state with a prompt to practice drills from the library when no training was logged on the selected date.
- **Signed-Out State:** Signed-out visitors see a preview card describing daily consistency tracking, personal bests, and streak logging with a direct link to sign in.

## Personal Weekly Training Plan & Past Plans — `/training`

Signed-in players always have a default weekly training plan ready on `/training` for the current week, eliminating any requirement to "create plan" to get started:
- **Header:** Responsive mobile-friendly header featuring the plan title (**My Weekly Plan** or **Past Weekly Plan**, or custom title) and **Past Plans** modal button on the top row, with a dedicated sub-row for the week date ("Week of [Sunday Date]"), previous/next stepper buttons, and an inline **← Current Week** return link when viewing an archived week.
- **Past Training Plans Modal:**
  - Accessible dialog displaying all historical plans in reverse chronological order.
  - Each card shows: "Week of [Date]", custom or default plan title, focus notes, and a progress bar ("X of Y drills practiced · Z% Completed").
  - **View Plan Drills:** Expandable section detailing all drills configured in that plan, showing category badges, target benchmarks, and practice status ("Practiced ✓" with green checkmark vs "Incomplete").
  - **View on Training Page →:** Direct link to load that archived week into the main Weekly Plan card on `/training`.
- **Default Empty Plan:** When visiting `/training`, players see their active weekly plan container immediately. If empty, it reads **No drills planned** ("Add up to 6 drills to practice this week.") with a single prominent **+ Add Drills** primary button. Redundant edit buttons are omitted when no drills exist.
- **Plan Actions:** **+ Add Drills** toggles an inline drill picker (featuring live drill search and category filter pills; reads **Done Adding** while open and is hidden once the plan has 6 drills). Personal plans are managed entirely in place on the training page without requiring a separate edit form.
- **Inline Drill Removal:** Drills can be dropped immediately without leaving the main page. Each drill row in the weekly plan card features an **✕** remove button that instantly unassigns the drill and updates progress. Inside the expandable drill picker, clicking **In Plan ✓** on an active drill similarly removes it.
- **Participant Format Restrictions:** Group drills (`participantFormat === "group"`) cannot be added to an individual plan. In the drill library, group drills display a dedicated **Group Drill** badge instead of "+ Add to Plan", and are omitted from individual plan selectors. Individual plans support individual and partner drills.
- **Target Week Selector:** Formatted human-readably as "Week of [Sunday Date]" (e.g. "Week of Nov 22, 2026 (Current Week)") rather than raw week numbers.
- **Drill Search & Category Filtering:** The inline plan picker includes a search input with clear button and category filter pills to quickly find drills by title, description, or skill category.
- **Drill Selection:** Select 1 to 6 focus drills from the challenge library.
- **Inline Goal & Benchmark Editing:** Players can edit custom target benchmarks directly on the main training page. Tapping the target benchmark badge on any drill row in the plan card opens an inline numeric input with quick save (`✓`) and cancel (`✕`) controls. Custom target benchmarks override default template goals and are evaluated when logging results to determine target benchmark bonuses. On compact viewports, target benchmarks sit cleanly below the drill title to ensure long drill names wrap naturally without being cut off, while larger screens display the benchmark badge in the row's right action cluster.
- **Training Weeks:** A training week runs Sunday through Saturday. An attempt counts toward a weekly plan when it is recorded between that Sunday at 00:00 and the next Sunday at 00:00 (server time).
- **Weekly Progress Tracking:** Once the plan has drills, a progress bar with the label "X of Y drills practiced" (a drill counts once any attempt is logged that week, whether or not its goal was met) and weekly attempt counts (`N attempt(s)`) update as attempts are recorded without crossing out drills as finished.
- **Drill Preview Drawer:** Tapping a drill's title in the personal or group weekly plan opens a bottom-sheet drawer showing the drill's target, **Personal Best**, up to 5 **Recent Results** (with dates, linked partner names, and notes), and a **View Full History →** link.
- **Direct In-Plan Result Recording:** Players can record attempts directly on each drill item in their plan card via **+ Log Attempt** without searching for the drill in the library. An inline logger expands right in the plan card, uses labels and units congruent with the drill's target (e.g. `Points Won` / `points`, `Games Won` / `games`, `%` for accuracy), allows linking a partner from the player's group rosters on partner/group drills, and supports saving multiple attempts within the same session (`Save Attempt` → `Save Another Attempt`).
- **Add and Remove from the Library:** In the Drill Library below, every eligible drill card provides a one-click **+ Add to Plan** button to append drills to the current weekly plan. Once in the plan, the button transforms into an active **In Plan ✓** toggle that can be clicked directly to remove the drill.

## Group Weekly Training Plans Under Personal Plan

When a viewer belongs to one or more groups that have an active weekly training plan:
- Each group plan appears directly underneath the player's personal training plan on the main Training Hub (`/training`).
- **Prominent Group Name & Subtle Badge:** Each group card features the group name prominently with a subtle badge showing the plan title, avoiding nested cards. A "X of Y drills practiced" progress bar shows the viewer's own progress.
- **Vertical Drill List:** Individual drills are presented as a clean vertical list separated by subtle dividers, showing weekly attempt counts.
- **Direct In-Plan Recording:** Group members can see all drills assigned for that week, see their weekly attempt counts, link partners from the group roster, and record multiple attempts via **+ Log Attempt**.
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
- **Collapsible Filter Section:** Tapping the filter icon button reveals the expandable filter panel, housing both Skill Category and Participant Format filter controls, along with a "Reset filters" shortcut. When landing on a pre-filtered view (e.g. from the Practice Profile), the filter panel automatically opens.
- **Interactive Category Badges:** Tapping the Category badge on any drill card filters the list directly to that category, opening the filter panel if collapsed (and toggles back to All Drills if tapped again).
- **Skill Category Filter Pills:** Category pill controls allow quick filtering across **All Drills** and each category that has drills (**Dinking**, **Third Shot**, **Serving**, **Volleys**, **Resets**, **Strategy**; **Conditioning** appears only once it has drills).
- **Participant Format Filters:** Format pill buttons allow filtering by drill structure: **All Formats**, **Solo** (individual), **Partner**, and **Group**.
- **Active Filter Counter & Clear All:** Displays live result counts (e.g. "Showing X of Y drills") alongside a single-click **Clear all** shortcut whenever search terms or non-default category/format filters are active.
- **Instant Filtering with URL Preservation:** Filter and search state is synchronized to the URL (`?q=`, `?category=`, `?format=`) using `history.replaceState`, allowing filtered drill views to be bookmarked or shared while keeping open result loggers intact.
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

Each drill in the library is presented in an editorial neobrutalist card focused on browsing, personal best tracking, and weekly plan integration:
- **Filterable Category Badge:** Tapping filters the browser to that category.
- **Practiced Badge:** Highlights drills practiced in the current calendar week.
- **Add to Plan Action:** One-click **+ Add to Plan** button (updating to **In Plan ✓** with a black border and black text) to append drills to the current weekly plan, or a dedicated **Group Drill** tag for group drills.
- **Drill Title Link:** The title links directly to the drill's dedicated history and practice page (`/training/drills/[challengeId]`).
- **Compact layout:** Each card is a short, scannable list item: category (and **Practiced** / plan status) on top, the drill name, one personal-best line, and the **About this drill** disclosure toggle. The description, setup and target are folded away until opened, keeping the 30-drill library compact and fast to browse on phones.
- **Personal Best line:** A small pickleball medal marked **PB** (the same medal as the drill history podium; greyed out until the drill has a result), then the player's lifetime highest score or best time for that drill, or "No attempts yet". Once the drill has attempts, a 44px **History** link opens the drill history page.
- **About this drill:** A 44px toggle (**About this drill** / **Hide details**) that reveals the drill description, **How to practice** (court setup, target cones, rules) and the **Target Benchmark**.
- **Result Recording Locations:** In-line attempt logging is omitted from the browsing library to prevent clutter and distraction. Players record attempts either directly on their assigned drills in their weekly training plan (`PersonalTrainingPlanCard` and `GroupWeeklyPlanCard`) or via the dedicated **Drill History** page (`/training/drills/[challengeId]`).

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
- **Attempts list:** Newest first, with value, weekday and date, linked partner name(s) when recorded, and notes. The three podium attempts carry small matching pickleball medals (**PB**, **2**, **3**). Attempts the player logged themselves have a two-step **Delete** (Delete → Delete / Keep) for correcting mistakes; on failure an error and **Retry delete** are shown. Attempts logged by a partner are listed without a delete control.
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
- **Unified Desktop Max Width:** The training hub aligns with `max-w-4xl mx-auto` and a 2-column drill grid (`sm:grid-cols-2`), matching the layout proportions and container widths of the Home and Groups tabs without over-stretching on wide monitors.
- **Safe Area Bottom Navigation Clearance:** The page maintains ample bottom padding (`pb-28`) ensuring all cards and action buttons remain fully visible above the fixed mobile bottom navigation bar and home indicator.

## Visual Styling & Design System
- **Unified Neo-brutalist Border Weights**: Outer cards, calendar stat cards, drill containers, and buttons utilize standardized 2px borders (`border-2 border-black`), with subtle 1px internal dividers or grid lines.
- **Interactive Element Shadows**: Offset drop shadows (`shadow-[2px_2px_0px_0px_#000]` or `shadow-[3px_3px_0px_0px_#000]`) are reserved exclusively for interactive elements like action buttons, active navigation toggles, and clickable links. Non-clickable containers and cards omit drop shadows.

