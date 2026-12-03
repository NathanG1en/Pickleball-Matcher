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
- **Chapter animations**: Each page replays its entrance motion when it becomes active (staggered card rises, growing monthly bars, stamp-in personality badge, sliding VS rivalry avatars, drawing rating sparkline, and the partner paper pop-up).
- Under reduced motion there is no pop-out, page turns are instant, chapter animations and the partner pop-up show in their finished positions, and the Lottie ball shows a still frame.

## Dynamic Pages

The book's chapters are dynamically selected and ordered from the player's completed matches in `RECAP_YEAR`, omitting chapters that lack enough data:

1. **Cover** — as above.
2. **Your Year in Pickleball** — Always shown as Page 1. Summarizes total matches, wins, losses, win rate, and rating shift (or a court-is-open welcome when no matches are logged yet).
3. **You Were a Regular** *(3+ matches)* — Peak month, 12-month activity bar chart, active weeks, average matches per week, and unique partners.
4. **Your Pickleball Personality** *(1+ matches)* — Assigns an archetype (*The Winning Machine*, *The Giant Slayer*, *The Dynamic Duo*, *The Social Butterfly*, *The Gym Rat*, *The Comeback Kid*, *The Rising Challenger*, or *The Steady Hand*) with supporting traits.
5. **The Winning Numbers** *(3+ matches, 1+ win)* — Longest winning streak with its date range, average point differential, and most dominant victory scoreline with the players on court.
6. **Your Partner in Crime** *(2+ matches with a partner, or Chemistry Spotlight fallback)* — Features the paper pop-up book flap, avatar on a zig-zag spring, synergy or win rate together, and optional highest-win-rate partner callout.
7. **Your Biggest Rivalry** *(3+ matches vs same opponent)* — Head-to-head record (`W – L`) and match count against the most-played opponent.
8. **The Giant Slayer** *(won a rated match as >= 0.05 DUPR underdog)* — Compares your squad and opponent names/ratings, rating gap, and final score.
9. **Your Rating Journey** *(2+ rated matches)* — Classifies the season arc (*The Glow-Up*, *Quiet Progress*, *Steady as Ever*, *The Plot Twist*, *The Comeback Arc*, or *The Rollercoaster*) with a sparkline chart and start/peak/finish DUPR ratings.
10. **Your Group Identity** *(3+ matches in top group)* — Most-played group, milestone badge, and group win rate.
11. **That's a Wrap** *(1+ matches)* — Keepsake summary card with a **Share Recap** button that uses native share or copies the summary to the clipboard.

## Navigation & Auto-Advance

- **Story progress bar**: Above the book, a segmented progress bar shows one segment per page. Completed pages stay filled, the active page fills smoothly over 6 seconds, and upcoming pages stay empty.
- **Auto-advance**: Each page automatically advances to the next page once its 6-second timer completes, stopping on the final page.
- **Tap/click & press-and-hold**: Tapping or clicking the left half of the book goes backward, and tapping or clicking the right half goes forward (both reset the timer). Pressing and holding on the book pauses the progress bar at its current position; releasing resumes from where it left off without advancing.
- Below the book: a white **Back** button (disabled on the cover), a page indicator (`Cover`, `Page 1 of N`, ...), and a lime primary button labelled **Open** on the cover and **Next** after that (disabled on the last page).
- When the book has keyboard focus, the Left and Right arrow keys turn pages.
- Only the visible page is exposed to assistive tech; the others are hidden and inert.
