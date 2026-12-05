# Pickleball Recap — `/recap`

A year-end recap of the player's season, shown as a small book that pops out onto the page and flips page by page. It launches at the end of 2026; until then it is a preview.

## Access

- **Preview only**: The route is gated on the server by `RECAP_PREVIEW_USERNAMES` in `src/lib/recap/access.ts`. Signed-out visitors and any signed-in player not on that list get the standard 404 page.
- **Entry point**: Allowed players see a lime **Your 2026 Recap** link card on their own profile (`/players`), between Overall Stats and the Chemistry Spotlight. Nobody else sees it. See [profile.md](profile.md).
- **At launch**: Remove the allowlist so `canViewRecap` allows every signed-in player.

## Layout & Motion

- A **Back to profile** text link sits above the book.
- **Pop-out**: On load the book rises from below, tilted and small, and springs up to full size (about 0.9s).
- **Page flips**: Each page turns over on its left edge (about 0.7s) and swings away; going back turns it back into place.
- **Cover**: A lime cover reading "[Name]'s Pickleball Recap 2026", with a looping Lottie animation of a rigid pickleball bouncing. It keeps its round shape and rebounds sharply off the ground. Each loop has three bounces of slightly different heights, and the ball drifts a few pixels side to side. Its shadow follows it and grows as it lands.
- **Chapter animations**: Each page replays its entrance motion once when it becomes active (staggered card rises plus one focused visual per chapter—such as sliding scoreboard wins/losses, popping scorecard ring, rating height markers, group initials assembly, tangled/dashed/curved connectors, staggered tour & calendar dots, shield draw, target-margin bar, card flips, two-stage comeback curve, and keepsake corner fold—all settling within ~500 ms).
- Under reduced motion there is no pop-out, page turns are instant, chapter animations and the partner pop-up show in their finished positions, and the Lottie ball shows a still frame.

## Dynamic Pages

The book starts with the **Cover** and **Your Year in Pickleball**, selects up to **13 personalized chapters** from the pool below (balancing personal, competitive, social, humorous, and group-wide categories while avoiding redundant partner/opponent/rating pages), and closes with **That's a Wrap**:

1. **Cover** — as above.
2. **Your Year in Pickleball** — Always shown as Page 1. Summarizes total matches, wins, losses, win rate, and rating shift (or a court-is-open welcome when no matches are logged yet). When there are matches, a small side-on court sits above the stats: a net, a paddle at each end, and two pickleballs rallying in a two-ball drill. One ball is a high deep shot and the other a low dink, each bounces once on the far side, and the paddles swing on every hit. The rally plays once (about 2.5 seconds) when the page comes up, then stops with each player holding a ball at their paddle, and a faint **Tap to replay** fades in above the net. Tapping the court (or pressing Enter or Space on it) plays the rally again without turning the page. It freezes while the recap is paused or held. It grows to fill the spare space (up to 96px tall) and shrinks first on small screens, so the stats always fit. Under reduced motion it shows the resting pose and no hint.
3. **Selectable Chapter Pool** *(up to 13 chosen per player)*:
   - **Personal & Activity**: *You Were a Regular*, *Chronically Booked*, *Your Pickleball Personality*, *Your Group Identity*, *The Glow-Up* (net rating gain), *The Comeback Arc* (rating decline or recovery), and *Your Rating Journey* (steady/rollercoaster arcs).
   - **Competitive**: *The Winning Numbers*, *The Nemesis*, *The Revenge Tour*, *The Giant Slayer*, *The Power Couple* (5+ games together), and *The Group Menace*.
   - **Social**: *Your Partner in Crime* (paper pop-up flap), *The Loyalty Award*, *The People's Champion*, and *The Group Celebrity*.
   - **Humorous**: *It's Complicated*, *The Unfinished Business*, *The Plot Armor* (close wins within 2 pts), *The Almost-There Award* (narrow losses within 2 pts), *The Serial Rematcher*, and *The Plot Twist* (upset loss).
   - **Group-Wide** *(shown when the player has 5+ matches in their primary group)*: *The Dynamic Duo*, *The Upset of the Season*, and *The Group Villain*.
4. **That's a Wrap** *(1+ matches)* — Keepsake summary card with a **Share Recap** button that uses native share or copies the summary to the clipboard.

## Navigation & Auto-Advance

- **Story progress bar**: Above the book, a segmented progress bar shows one segment per page. Completed pages stay filled, the active page fills smoothly over 6 seconds, and upcoming pages stay empty.
- **Auto-advance**: Each page automatically advances to the next page once its 6-second timer completes, stopping on the final page.
- **Pause button**: A round white pause button sits at the right end of the progress bar. Pressing it stops the auto page turn and freezes the active segment, and the icon switches to play. Pressing it again resumes from the same point. While the book has keyboard focus, the Space key toggles it too. Turning pages by hand while paused stays paused, and the new page's timer starts from zero.
- **Tap/click & press-and-hold**: Tapping or clicking the left half of the book goes backward, and tapping or clicking the right half goes forward (both reset the timer). Pressing and holding on the book pauses the progress bar at its current position, and releasing resumes it without advancing. A pause set with the pause button stays on after release.
- Below the book: a white **Back** button (disabled on the cover), a page indicator (`Cover`, `Page 1 of N`, ...), and a lime primary button labelled **Open** on the cover and **Next** after that (disabled on the last page).
- When the book has keyboard focus, the Left and Right arrow keys turn pages.
- Only the visible page is exposed to assistive tech; the others are hidden and inert.
