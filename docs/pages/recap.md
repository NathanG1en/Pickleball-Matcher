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
- Under reduced motion there is no pop-out, page turns are instant, the page 2 pop-up shows in its finished position, and the Lottie ball shows a still frame.

## Pages

1. **Cover** — as above.
2. **Page 1 — Your 2026 on court**: Placeholder copy for now.
3. **Page 2 — Your highest chemistry partner**: The partner's avatar, name, `@username`, synergy pill (`+21% Synergy`, green when positive, red when negative) and matches played together. It uses the same partner and score as the profile's Chemistry Spotlight (all-time chemistry, not yet limited to 2026). When the page lands it plays a paper pop-up: the partner's name card folds up out of a dashed crease like a pop-up book flap, the avatar springs up from the card on a zig-zag paper strip and wobbles, and the synergy pill swings in from a pink pin. The pop-up replays each time the reader turns back to the page. With no chemistry yet, the page explains that chemistry tracks doubles partners who have player accounts.

## Navigation & Auto-Advance

- **Story progress bar**: Above the book, a segmented progress bar shows one segment per page. Completed pages stay filled, the active page fills smoothly over 6 seconds, and upcoming pages stay empty.
- **Auto-advance**: Each page automatically advances to the next page once its 6-second timer completes, stopping on the final page.
- **Tap/click & press-and-hold**: Tapping or clicking the book advances to the next page (and resets the timer). Pressing and holding on the book pauses the progress bar at its current position; releasing resumes from where it left off without advancing.
- Below the book: a white **Back** button (disabled on the cover), a page indicator (`Cover`, `Page 1 of 2`, ...), and a lime primary button labelled **Open** on the cover and **Next** after that (disabled on the last page).
- When the book has keyboard focus, the Left and Right arrow keys turn pages.
- Only the visible page is exposed to assistive tech; the others are hidden and inert.
