# Find Players Directory — `/players/find`

The Find Players directory allows registered players to discover other members across the Pickleball Community by name or username, filter by rating and gender, and open player profiles.

## Navigation & Access

- **Access Points**:
  - Accessible via the homepage unified search bar (`/`) when the scope is toggled to "Players" (or clicking "Browse all players →").
  - Accessible from the desktop and mobile navigation bars under "Players".
- **Authentication**: Requires an authenticated player account. Unauthenticated visitors are redirected to `/player-login?next=%2Fplayers%2Ffind`.

## Page Structure & Controls

### 1. Unboxed Header

- The "FIND PLAYERS" header sits directly on the dot-grid canvas without a surrounding border or card fill.
- Vertical spacing between the header and search input is tightly tuned to bring player cards above the fold on mobile viewports.
- On mobile, scrolling past the header reveals a slim contextual bar showing "Find Players" (tap to scroll to top) and a compact search icon button that jumps back to and focuses `#player-search`.

### 2. Search & Filter Bar

- **Live Search**: Filtering updates instantaneously as the user types, eliminating the need for a separate search button.
- **Search Input**:
  - Features an internal magnifying glass icon on the left.
  - Complete placeholder text reads: `"Search name or username"` without clipping on mobile screens.
  - An inline clear button (`✕`) appears when query text is present.
  - Search query is synchronized with the URL query parameter (`?q=...`) using history replace state.
- **Compact Filter Button**:
  - Positioned beside the search input, styled with a crisp 2px black border and tactile shadow.
  - Highlights with a vibrant `#ccff00` lime fill when filters are active or the panel is open, displaying an active filter badge counter.
- **Expandable Filter Panel**:
  - **Gender Filter**: All, Male, Female.
  - **Minimum Rating Filter (DUPR)**: All, 3.0+, 3.5+, 4.0+, 4.5+.
  - **Reset**: Provides a one-click "Reset all" action to clear active filters.

### 3. Tappable Player Cards

- **Direct Navigation**: The entire player card is an interactive link with neobrutalist styling, interactive drop shadow, and tactile active-press feedback that opens `/players/[username]`. Separate "View Profile" buttons are removed.
- **Affordance**: A subtle right chevron (`>`) is aligned to the right side of each card.
- **Text-Focused**: Cards intentionally omit user avatars to maintain a clean, uncluttered, text-focused aesthetic.
- **Full Handles**: Usernames (`@username`) are displayed in full using `break-all` without truncation.
- **Privacy Protections**: A card shows a player's gender only when their **Profile** setting allows the viewer, and their rating only when their **Rating** setting does. `Group Members` details show to people on a roster with them. The server builds each card's data (`src/lib/players/find-player-summary.ts`), so hidden details never reach the browser, and neither do password hashes, emails or preferences. Players with a hidden gender or rating don't appear in results for that filter.
