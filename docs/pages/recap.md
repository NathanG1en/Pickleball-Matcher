# Pickleball Recap — `/recap`

A year-end recap of the player's season, shown as a collection of matchday posters bound into a book that pops out and flips page by page.

## Access

- **Signed-in players**: Every signed-in player can open `/recap` and see their recap entry points. Signed-out visitors get the standard 404 page.
- **First-launch home portal**: If a signed-in player has not yet seen the current recap year (`uiPreferences.seenRecapYears`), launching `/` shows the regular home screen first, then after 500ms slams a **Pickleball Recap** portal in from the top-left over the visible home screen using Lottie animations (with **Open Your 2026 Recap →** and **Go to Home**). Opening `/recap` (on client mount, so route prefetching never marks it seen) or dismissing the portal records the year as seen. In development, `/?recapPortal=1` replays the portal animation on demand. See [home.md](home.md).
- **Persistent entry points**: Afterwards, signed-in players can reopen their recap anytime from the lime **Your 2026 Recap** card on the home screen (`/`, linking to `/recap?from=home`) or on their own player profile (`/players` and own `/players/[username]`, between Overall Stats and the Chemistry Spotlight). See [profile.md](profile.md).

## Layout & Motion

- A **← Profile** back button (`aria-label="Back to profile"`) sits above the book when opened from the profile (omitted when opened from the home screen with `?from=home`, since Home is directly accessible in the navigation bar).
- **Pop-out**: On load the book rises from below, tilted and small, and springs up to full size (about 0.9s).
- **Page flips**: Each page turns over on its left edge (about 0.7s) and swings away; going back turns it back into place.
- **Poster styling**: The recap shares the roster/group screens' Barlow Condensed display type, cream stock, black borders, and lime accent. Each leaf uses one flat color field: lime for annual totals and wins, sky for relationships, yellow for personality/activity, coral for rivalry/upsets, and cream for rating journeys and the final keepsake. Hero callouts sit between crisp black rules, supporting numbers sit inside framed 2px black stat boxes and divided grids, and chapters include inline graphs (win/loss and head-to-head split bars, percentage meters, monthly bar charts, a court calendar heatmap on *Chronically Booked* starting from the October 2026 app launch with a dashed vertical `APP LAUNCH` marker, and gridlined rating sparklines) wherever the stats support them. Static poster surfaces have no shadows.
- **Cover**: Oversized “Pickleball Recap” lettering, a court-line graphic and large year, followed by the player's name. The existing bouncing Lottie pickleball sits within the court graphic. The year remains available to assistive technology in the cover heading.
- **Composition**: Annual matches and standout scores use large numerals; partner and personality chapters emphasize names and identities; rating charts occupy a larger central area. Long names wrap, including on the closing summary. A small footer identifies the recap and page number.
- **Sizing**: The book is up to 416px wide with a viewport-aware height and a 576px minimum. Pages can scroll internally when unusually long content or larger text needs more room. Each visible poster is a named keyboard-focusable region; vertical arrows and Space scroll it, while focusing the outer book provides page-turn and pause shortcuts. Pause, Back, Next, and Share controls have at least 44px height.
- **Chapter animations**: Existing page-entry motions, partner pop-up, chart draws and rally are retained. The closing keepsake uses a simple entrance rather than a nested card/corner-fold treatment.
- Under reduced motion there is no pop-out, page turns are instant, chapter animations and the partner pop-up show in their finished positions, and the Lottie ball shows a still frame.

## Dynamic Pages

The book starts with the **Cover** and **Your Year in Pickleball**, selects up to **12 personalized chapters** from the pool below (up to **14 pages** total after the cover, always including *Your Partner in Crime* and *The Power Couple* when the player has doubles partners, prioritizing *Chronically Booked* for regular players, and balancing personal, competitive, social, humorous, and group-wide categories while avoiding redundant partner/opponent/rating pages), and closes with **That's a Wrap**:

1. **Cover** — as above.
2. **Your Year in Pickleball** — Always shown as Page 1. Summarizes total matches, wins, losses, win rate, and rating shift (or a court-is-open welcome when no matches are logged yet). When there are matches, a small side-on court sits above the stats: a net, a paddle at each end, and two pickleballs rallying in a two-ball drill. One ball is a high deep shot and the other a low dink, each bounces once on the far side, and the paddles swing on every hit. The rally plays once (about 2.5 seconds) when the page comes up, then stops with each player holding a ball at their paddle, and a faint **Tap to replay** fades in above the net. Tapping the court (or pressing Enter or Space on it) plays the rally again without turning the page. It freezes while the recap is paused or held. It grows to fill the spare space (up to 96px tall) and shrinks first on small screens, so the stats always fit. Under reduced motion it shows the resting pose and no hint.
3. **Selectable Chapter Pool** *(up to 12 chosen per player)*:
   - **Personal & Activity**: *You Were a Regular*, *Chronically Booked* (prioritized for players who play regularly), *Your Pickleball Personality* (scored across 9 archetypes — *The Winning Machine*, *The Giant Slayer*, *The Dynamic Duo*, *The Social Butterfly*, *The Gym Rat*, *The Comeback Kid*, *The Clutch Closer*, *The Rising Challenger*, and *The Steady Hand* — so each player gets their most distinctive fit), *Your Group Identity*, *The Glow-Up* (net rating gain), *The Comeback Arc* (rating decline or recovery), and *Your Rating Journey* (steady/rollercoaster arcs).
   - **Competitive**: *The Winning Numbers*, *The Nemesis*, *The Revenge Tour* (rematch wins over opponents who beat you earlier in the season, explained inline on the card), *The Giant Slayer*, *The Power Couple* (always included when the player has a winning doubles partnership, preferring 5+ games together), and *The Group Menace*.
   - **Social**: *Your Partner in Crime* (always included for doubles players; paper pop-up flap clearly highlighting the teammate played the most matches with, along with chemistry or shared win rate and matches together; no comparison to another partner), *The Loyalty Award*, *The People's Champion*, and *The Group Celebrity*.
   - **Humorous**: *It's Complicated*, *The Unfinished Business*, *The Plot Armor* (close wins within 2 pts), *The Almost-There Award* (narrow losses within 2 pts), *The Serial Rematcher*, and *The Plot Twist* (upset loss).
   - **Group-Wide** *(shown when the player has 5+ matches in their primary group)*: *The Dynamic Duo*, *The Upset of the Season*, and *The Group Villain*.
4. **That's a Wrap** *(1+ matches)* — Keepsake poster with the player/year, a large matches total, and labeled rows for **Sessions** (with court days when different), **Best Duo** (highest win-rate partner, falling back to best chemistry), **Rating**, and a dynamic **Standout Stat** pulled from the player's top highlight chapter (such as *Biggest Upset*, *Clutch Wins*, *Rematch Wins*, *Best Streak*, *Peak Week*, or *Court Circle*). Its **Share Recap** button renders a PNG image of the closing poster and opens the device's native share sheet with the image on phones; on desktop browsers without native file sharing, it opens a Share Recap dialog showing the rendered image with **Download Image**, **Copy Image**, and **Copy Text** actions.

## Navigation & Auto-Advance

- **Story progress bar**: Above the book, a segmented progress bar shows one segment per page. Completed pages stay filled, the active page fills smoothly over 6 seconds, and upcoming pages stay empty.
- **Auto-advance**: Each page automatically advances to the next page once its 6-second timer completes, stopping on the final page.
- **Pause button**: A 44px round white pause button sits at the right end of the progress bar. Pressing it stops the auto page turn and freezes the active segment, and the icon switches to play. Pressing it again resumes from the same point. While the book has keyboard focus, the Space key toggles it too. Turning pages by hand while paused stays paused, and the new page's timer starts from zero.
- **Tap/click & press-and-hold**: Tapping or clicking the left half of the book goes backward, and tapping or clicking the right half goes forward (both reset the timer). Pressing and holding on the book pauses the progress bar at its current position, and releasing resumes it without advancing. A pause set with the pause button stays on after release.
- Below the book: a white **Back** button (disabled on the cover), a page indicator (`Cover`, `Page 1 of N`, ...), and a lime primary button labelled **Open** on the cover and **Next** after that (disabled on the last page).
- When the book has keyboard focus, the Left and Right arrow keys turn pages.
- Only the visible page is exposed to assistive tech; the others are hidden and inert.

## Development preview

`/recap-design-preview` is available only in development for signed-in players. It loads real recap data from the database for the signed-in player (and also supports `?username=<handle>` to inspect any dev account, or `?sample=1` to view all 28 sample chapter types). Outside development, it always returns 404.
