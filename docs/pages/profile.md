# Player Profile — `/players` & `/players/[username]`

The player profile page is where athletes can review their rating, track their game and session history, discover their best chemistry partners, see their joined groups, and manage their account details and privacy controls.

## Overview & Routing

- **Personal Profile (`/players`)**: Accessible from the home page or navigation menu when signed in. Automatically loads the authenticated player's profile in owner mode. Unauthenticated visitors are redirected to `/player-login`.
- **Public Profile (`/players/[username]`)**: Accessible by clicking player usernames or "View profile" across group rosters, chemistry spotlights, and search results. Requires a signed-in player account; unauthenticated visitors are redirected to `/player-login?next=...`.
  - When the signed-in player visits their own `@username`, the page renders in owner mode with full editing capabilities.
  - When viewing another player, the page displays a read-only view that strictly honors the target player's privacy controls.

## Profile Sections

1. **Header & Identity**:
   - **Avatar & Display Name**: A circular pastel avatar displaying the player's initials (or chosen icon) sits in the top-left of the profile header above the display name (rendered in its original capitalization without forced uppercase). In owner mode, a small black pencil button in a white circle on the bottom-right corner of the avatar opens a customization sheet (bottom sheet on mobile, centered modal on desktop) where the player can choose between their initials or an icon and pick a pastel background color.
   - **Metadata Row**: Displays `@username`, gender (`Male` or `Female`), and the account visibility pill (`Everyone`, `Group Members Only`, or `Only You`) with its info tooltip trigger inline.
   - **Skill Tier & Rating Footer**: Separated by a thin divider at the bottom of the header card, showing `Skill Tier` on the left and a lime-filled `Rating` pill on the right (hidden if rating is private).
   - **Recovery email banner:** on one's own profile (`/players` and `/players/[username]` in owner mode), while no recovery email is on file or it isn't verified yet. When no recovery email is attached, an attention strip displays a yellow envelope-with-alert tile, **No recovery email**, "You don't have a way to recover your account if you forget your password.", **Not now**, and **Add email →**. The unverified version shows **Recovery email not verified**, the email, **Resend code · Change email** and **Enter code →**. Hidden once verified. See [auth.md](auth.md).
   - **Owner Controls**: "Edit Profile" button to enter edit mode, and three-dot options menu (`···`) with "Settings", "Replay Tutorial", and "Log Out".
2. **Overall Stats** (above Partner Chemistry):
   - Unified 3-column stat bar showing total **Sessions**, **Wins**, and **Losses** across all groups, paired with a bottom **Win Rate** percentage and lime progress bar.
   - **Privacy fallback**: Displays a locked notice ("Stats Private") if the player has hidden rating & stats.
   - **Recap link (owner only)**: On `/players` and on their own `/players/[username]`, signed-in players see a lime **Your 2026 Recap** link card between Overall Stats and the Chemistry Spotlight, opening [`/recap`](recap.md). Other viewers never see it.
3. **Chemistry Spotlight & Mutual Chemistry**:
   - **Best Partner**: Placed below Overall Stats, retaining the lime-to-yellow gradient card highlighting the partner with whom the player shares the highest synergy score, along with matches played together and percentage synergy boost.
   - **Mutual Chemistry**: When another signed-in player views the profile, displays mutual partner chemistry between the viewer and the profile owner in the main content stream.
   - **No partner yet**: With no chemistry yet, the card explains that chemistry only tracks doubles partners who have player accounts, so games with guest partners don't unlock it.
   - **Privacy fallback**: Displays a locked notice ("Chemistry Private") if the player has hidden partner chemistry.
4. **My Groups / Groups**:
   - Clean white bordered card listing all groups where the player is an active member or organizer, showing member count and quick links.
   - When viewing one's own profile, provides lime "Create" and white "Find groups" shortcut buttons.
   - **Privacy fallback**: Displays a locked notice ("Groups Private") if the player has hidden group memberships.
5. **Practice Profile** (owner only):
   - Shown only to the profile owner (on `/players` and on their own `/players/[username]`), under My Groups. Other viewers never see it.
   - **Collapsed by default:** the card is a disclosure. Closed, it shows the title, a one-line summary ("3 of 6 skills tested · Focus: Resets 48%"; with no scored skills it matches the cases below: "No skills tested yet", "Nothing scored in the last 60 days", or "No scored drills yet"), and a chevron button. Tapping anywhere on the header opens the full card below. Each time it opens, the card plays a short reveal (about 1.3s): the body unfolds, the hexagon outline draws itself, axis labels fade in around it, the skill shape springs out from the centre, each skill dot drops in with a pickleball-style bounce in turn, the skill bars fill left to right, and the focus suggestion pops in last. Content stays usable throughout, and there is no motion when the device asks for reduced motion.
   - A hexagon with six skills — Dinking, Third Shot, Resets, Volleys, Serving, Strategy — scored as the average, across drills tried in that skill, of the player's best result in the last 60 days divided by the drill's target (capped at 100%). The outer ring is 100% of target; the inner ring is 50%.
   - Skills with no scorable attempts are drawn as dashed spokes labelled **Not tested** (never zero). The filled shape connects tested skills once at least three are tested; a hollow point marks a score based on a single attempt.
   - Win-based drills are excluded (results depend on the opponent), as are completion drills and drills without a target.
   - **Focus suggestion:** the lowest tested skill below target ("Focus next: Resets · 48% of target") with a **Practice [Skill]** button; once every tested skill is at target it suggests an untested skill; with no scored skills the copy depends on why, and each case links to `/training`:
     - Never logged a drill: "Start your practice profile" ("Log any drill with a target to see where each skill stands.").
     - Practiced, but nothing in the last 60 days: "Nothing scored in the last 60 days" ("Log a drill to refresh your profile.").
     - Practiced recently, but only unscored drills (win-based, completion, or no target): "No scored drills yet" ("Win-based games aren't scored. Log a drill with a target to score your skills.").
     - The focus suggestion is always a white card, and the home screen's pickleball sits beside its button (**Go to Training** or **Practice [Skill]**). When the card opens, the ball drops in from above (from a slightly different spot each time: up to about 50px left or 65px right, and from a varying height), bounces a few times, spinning in the direction it travels, and always settles in the same place next to the button (after the reveal, about 2.5s in total). Once settled it behaves like the home screen ball: tap or hover to make it bounce. The profile never plays or uses up the home page's once-per-session bounce.
     - Every skill at target: the card reads "Every skill is at target" ("Raise the bar with harder goals in your weekly plan.") with no button, and the ball celebrates instead. After it settles it does two victory hops, flipping once on the first, while two rounds of small black sparks burst around it. With reduced motion the ball just sits there and no sparks are shown.
   - **Skill list:** each skill shows its % of target with a bar and "N drills · N attempts" (plus "early estimate" for a single attempt) or "Not tested yet". Every row and hexagon label links to `/training?category=[skill]`, which opens the drill library filtered to that skill.
   - Footer: "Last practiced N days ago" (or "No drills logged yet.").
6. **Score History Chart**:
   - Visual trend of rating progression over time across completed sessions. Hidden if rating & stats are private.
   - Week, Month, Year and All filters appear once the player has at least two sessions (hidden when there is no rating-over-time chart yet). Under the chart, a line reads "from → to rating" for the selected range. For **All**, "from" is the player's starting rating, so the line shows a change even after the first session.
   - **First session:** with exactly one session in range, there's no one-dot chart. A short note reads "[starting] → [current] rating after your first session." with "Play another session to see your rating trend over time." The chart appears from the second session.
   - **Interactive Swiping & Scrubbing**: Athletes can swipe across the rating timeline on touch devices or hover/drag on desktop to scrub through ratings over time without needing to tap individual dots. As you swipe across the chart, a vertical dashed guide line follows the gesture, highlighting the nearest session dot with an active ring, displaying a floating tooltip with the exact DUPR rating and session date, and updating active details under the chart. Tapping or releasing a swipe keeps the session pinned; clicking outside or pressing Escape dismisses the detail.
7. **Past Sessions**:
   - Features a compact **List | Calendar** segmented tab toggle in the header so players can switch between the chronological session list and a monthly calendar view (with month stepper, `Today` button, clean Apple Calendar-style week rows on mobile with a color-coded bar underneath active dates reflecting games played, boxed tiles with session-count bubbles on desktop, and a selected-day inspector).
   - Displays date, group name, session type (e.g. Regular or Open Play), and win/loss match records.
   - When viewed by the owner, includes direct links (`?from=profile`) to inspect session round results.
   - **Privacy fallback**: Displays a locked notice ("Past Sessions Private") if the player has hidden activity history.

## Edit Profile Mode

Clicking the **Edit Profile** button switches the header into in-page edit mode:
- **General Information**:
  - **Display Name**: Editable text field (up to 80 characters).
  - **Username**: Editable `@username` with live availability check against the database.
  - **Gender**: Dropdown to select Male or Female.
  - **Save Changes & Cancel**: The **Save Changes** button is disabled until at least one field is changed from its current value and valid. When disabled, the button displays in a flat, muted neutral gray with `cursor-not-allowed` and does not change color on hover. Saving persists changes immediately with live validation, or prompts to discard unsaved changes.

## User Settings Modal (`···` Options Menu)

Clicking the three dots (`···`) in the profile header opens the account actions dropdown, offering **Settings**, **Replay Tutorial** (resets first-visit tooltips and starts again on `/players/groups`), and **Log Out**. Selecting **Settings** opens the User Settings Modal. It's styled like the Session Settings and Group Settings dialogs: a fixed header with **Settings**, a gear icon, a **Close** button, full-width underline tabs (**Account**, **Privacy**, and **Alerts**), and a scrolling content area. Clicking outside the dialog or pressing Escape also closes it. It's organized into tabs:

### 1. Account Tab
- **Email**:
  - **Header:** **Email**, with a small **Change** link on the right (**Add** when there's no email).
  - **Address:** the email itself, or "No email yet" (with a note that you don't have a way to recover your account if you forget your password), followed by its status: a lime **✓ Verified** tag, or a yellow **Not verified** tag. Both are square-ish and black-bordered, like the rest of the app.
  - **Unverified email:** "Enter the 6-digit code we sent." with the code boxes from Verify Email right in the section.
    - **Checking:** a complete code is checked straight away. A right code switches the tag to **Verified**, hides the boxes and shows an "Email verified" toast. A wrong one shakes the boxes and says "That code didn't work. Check it, or send a new one."
    - **Didn't get it? Resend code:** sits under the boxes. It sends a fresh code, empties the boxes and changes to "New code sent."
  - **Change / Add:** opens an empty, focused field with **Cancel** and **Send code**. Sending switches the section to the new address, marks it not verified, closes the field and shows empty, focused code boxes for the code just sent.
    - **Send code** is disabled until the field holds a valid email that differs from the current one.
    - **Validation:** a malformed address is flagged when the field loses focus, with a red outline and a message under it. An empty field isn't flagged.
- **Change Password** (or **Set Password** for an account made with Google, which has none yet):
  - The heading is the only text. Each field has an eye toggle to show or hide what's typed.
    - **Current Password**: shown and required only when the account has a password. A wrong one shows "Current password is incorrect." under the box.
    - **New Password**: at least 10 characters, up to 72 bytes. Fewer than 10 is flagged in red when the field loses focus.
    - **Confirm New Password**: must match. A mismatch shows "Confirm password must match the new password."
  - **Update Password** (or **Set Password**) is enabled once the new password is long enough and confirmed, plus the current password when there is one. The new password is hashed with bcrypt (cost 12).
  - **After setting a first password:** the section switches to **Change Password** right away. From then on the server requires the current password to change it, and refuses an empty one with "Current password is required."

### 2. Privacy Tab
Single unified source of truth for visibility, organized as collapsible drawers per profile portion:
- The **Save Privacy Settings** button is disabled if no visibility options have been modified from the current saved settings (displaying in neutral gray with `cursor-not-allowed` and no green hover).
- Inside each drawer, options are presented as a clean list of choices (`Everyone`, `Group Members`, `Only You`) with a bold label, a lighter-weight and smaller description of that choice, and a radio button on the right that turns green (`#ccff00`) when selected.
- **Profile Page (Account Baseline & Visibility Ceiling)**: Sets who can discover and view your overall profile (`Everyone`, `Group Members`, or `Only You`). This acts as a strict ceiling for all child portions:
  - Setting Profile Page to `Only You` automatically clamps all other portions to `Only You` and disables higher options.
  - Setting Profile Page to `Group Members` caps child options to `Group Members` (disabling `Everyone`).
  - Setting Profile Page to `Everyone` permits all three visibility levels across child portions.
- **Activities & Past Sessions**: Controls who can see session history and game results (`Everyone`, `Group Members`, or `Only You`, capped by Profile Page).
- **Rating & Stats**: Controls who can see DUPR rating, skill tier, win/loss record, and rating chart (`Everyone`, `Group Members`, or `Only You`, capped by Profile Page).
- **Chemistry Spotlight**: Controls who can see synergy scores and best partner (`Everyone`, `Group Members`, or `Only You`, capped by Profile Page).
- **Groups**: Controls who can see joined groups and clubs (`Everyone`, `Group Members`, or `Only You`, capped by Profile Page).
- **Save Privacy Settings Button**: Persists privacy configurations and surfaces feedback toasts.

### 3. Alerts Tab
- **Court Alerts**: A single compact toggle switch controlling account-wide Web Push court poll alerts on the current device (with concise platform-specific 1-line guidance for iPhone/iPad Home Screen, Android Chrome, and blocked browser permissions, plus a note when alerts are active on other devices). See [polls.md](polls.md).

### Visibility Levels & Ceiling Rule (Modeled after Strava)
- **Everyone**: Visible to all players and public visitors.
- **Group Members**: Visible only to players who share at least one group with the player (and the player themselves).
- **Only You**: Visible only to the player themselves.
- **The Ceiling Rule**: No individual portion of a profile can be configured to be more visible than the overall Profile Page. Setting the Profile Page to `Only You` locks the entire profile and all of its contents to private. Each option row displays a green radio button when selected.

## Restricted & Private Profile States

When a player visits another athlete's profile:
- **Private Profile**: If the player set their Profile Page to `Only You` (or toggled account visibility to `Private`), non-owners see a locked card stating the profile is private; no stats, ratings, groups, chemistry, or session history are exposed.
- **Restricted Profile**: If the player set their Profile Page to `Group Members` and the viewer is not a co-member of any group, a locked card explains that the profile is only shared with group members.
- **Granular Customization**: If the profile is viewable, but specific portions (such as Past Sessions or Rating) are set to `Group Members` or `Only You`, those specific sections show polite privacy notices while allowing the rest of the profile to be viewed.

### Find Players & Search Privacy
In the community player directory (`/players/find`):
- **Unboxed Header**: The header sits directly on the dot-grid canvas without a surrounding card border or fill, pulling content higher above the fold.
- **Live Search & Filters**: Features live filtering as the user types (with internal magnifying glass icon) and a compact Filter button to filter by gender and minimum DUPR rating.
- **Tappable Player Cards**: Player cards are directly tappable links with a subtle right chevron (`>`) to open the player's profile, eliminating separate "View Profile" buttons. Usernames are displayed in full without truncation.
- **Privacy Controls**: For private players (`Only You`), their gender and current rating are hidden from other viewers to respect their privacy settings. Athletes with viewable profiles display their username, gender, and current rating.

## Shareable Guest Profile (`/guests/[shareToken]`)

Unclaimed guest players are backed by lightweight guest accounts so their rating stays unified across groups without appearing in global player search or Partner Chemistry.

- **Unlisted & Organizer-Only Sharing:** Accessible via an unguessable `/guests/[shareToken]` link (`noindex, nofollow`). Only hosts and organizers of a group the guest belongs to can see the **Share** button (in the profile header, guest bottom sheet, and roster `···` menu) to copy or send the link.
- **Navigation & Tab Memory:** Treated as part of the **Players** navigation tab (just like `/players/[username]`), so switching back to **Groups** and tapping **Players** returns to the guest profile; opening a guest profile from a group also displays a `← Back to Group` button.
- **Muted Gray Profile Layout:** Mirrors the structure of a registered player profile (`/players/[username]`) in a muted neutral gray palette (`#F4F4F5` surfaces, neutral avatar and rating pill) with a top-right **Share** button for hosts/organizers.
- **Visible vs. Blurred Sections:** Displays the guest's name, gender (if set), skill tier, DUPR rating (matching the group roster), overall stats (**Sessions**, **Wins**, **Losses**, and **Win Rate %**), and shared groups (only group names the viewer also belongs to). Account-only sections (**Partner Chemistry**, **Rating Trend**, and **Recent Activity / Past Sessions**) render as blurred locked previews explaining that they unlock once linked to a registered account.
- **Claiming via Share Link:** Recipients of the link can claim the guest profile into their own account:
  - **Signed-out visitors** see **Create Account & Claim** and **Sign in to claim** (preserving `?next=/guests/[shareToken]/claim` through signup, login, and Google OAuth so they return to the centered confirmation page instead of scrolling down the guest profile).
  - **Confirmation Page (`/guests/[shareToken]/claim`):** A centered single-card confirmation view (matching `/g/[groupId]/join`) displaying the guest's initials, name, rating, game/group summary, and **Confirm Claim** (or sign-in / sign-up links if signed out). Legacy `?claim=1` links on `/guests/[shareToken]` redirect here.
  - **Signed-in players** can confirm **Claim Profile** from either the confirmation page or the guest profile to merge all of the guest's group memberships and match history into their account (with a same-match collision guard), retire the guest share link, replay ratings and partner chemistry, and land directly on their own profile (`/players`).
- **Organizer Add to Group:** Organizers who belong to another group without this guest can add the guest directly from the right column so their rating stays synced across groups.

## Visual Styling & Design System
- **Cream Cards & White Controls**: Top-level cards (profile header, overall stats, synergy/chemistry, groups, rating history, recent activity, and practice profile) use warm cream (`#FFFDF7`), `rounded-2xl`, and crisp solid 2px borders (`border-2 border-black`) without drop shadows, while buttons, group rows, and nested boxes use pure white (`#FFFFFF`).
- **Interactive Element Shadows**: Offset drop shadows (`shadow-[2px_2px_0px_0px_#000]` or `shadow-[3px_3px_0px_0px_#000]`) are reserved exclusively for interactive elements like action buttons, tappable cards, and active controls.

